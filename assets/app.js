/**
 * ====================================================================
 * UQU ACADEMIC ASSISTANT — CORE ENGINE (ENTERPRISE EDITION)
 * ====================================================================
 * @version 5.0.0 (Merged Pages: Chat, GPA, Dashboard, Plan, Locations, Profile)
 */

(function () {
  'use strict';

  // =================================================================
  // 1. SYSTEM UTILITIES & HELPER CLASSES
  // =================================================================

  const Utils = {
    $: (sel, ctx = document) => ctx.querySelector(sel),
    $$: (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel)),

    createElement: (tag, className, text = '') => {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (text) el.textContent = text;
      return el;
    },

    Storage: {
      get: (key, fallback) => {
        try {
          const item = localStorage.getItem(key);
          return item ? JSON.parse(item) : fallback;
        } catch (e) {
          console.warn('Storage Error:', e);
          return fallback;
        }
      },
      set: (key, value) => {
        try {
          localStorage.setItem(key, JSON.stringify(value));
        } catch (e) {}
      },
      remove: (key) => localStorage.removeItem(key)
    },

    debounce: (func, wait) => {
      let timeout;
      return function (...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
      };
    },

    random: (min, max) => Math.floor(Math.random() * (max - min + 1) + min)
  };

  // =================================================================
  // 2. UI MANAGER (THEME, TOASTS, ANIMATIONS)
  // =================================================================

  class UIManager {
    constructor() {
      window.__ui = this;
      this.themeBtn = Utils.$('#themeToggle');
      this.navToggle = Utils.$('.nav-toggle');
      this.menu = Utils.$('#main-menu');
      this.toastEl = this.createToastContainer();
      this.init();
    }

    init() {
      const savedTheme = Utils.Storage.get('uqu_theme', 'auto');
      this.setTheme(savedTheme);
      if (this.themeBtn) {
        this.themeBtn.addEventListener('click', () => this.toggleTheme());
      }

      if (this.navToggle && this.menu) {
        this.navToggle.addEventListener('click', () => {
          const expanded = this.navToggle.getAttribute('aria-expanded') === 'true';
          this.navToggle.setAttribute('aria-expanded', !expanded);
          this.menu.classList.toggle('active');
        });
      }

      const yearSpan = Utils.$('#year');
      if (yearSpan) yearSpan.textContent = new Date().getFullYear();

      this.initScrollObserver();

      window.addEventListener(
        'scroll',
        () => {
          const header = Utils.$('.app-header');
          if (header) header.classList.toggle('scrolled', window.scrollY > 10);
        },
        { passive: true }
      );
    }

    createToastContainer() {
      let el = Utils.$('#app-toast');
      if (!el) {
        el = Utils.createElement('div', 'toast-container');
        el.id = 'app-toast';
        el.style.cssText =
          'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:9999;pointer-events:none;display:flex;flex-direction:column;gap:10px;';
        document.body.appendChild(el);
      }
      return el;
    }

    showToast(message, type = 'info') {
      const toast = Utils.createElement('div', `toast toast-${type}`, message);
      toast.style.cssText =
        'background:var(--fg);color:var(--bg);padding:12px 24px;border-radius:50px;box-shadow:0 10px 30px rgba(0,0,0,0.2);opacity:0;transform:translateY(20px);transition:all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);font-weight:600;font-size:0.9rem;';
      this.toastEl.appendChild(toast);

      requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
      });

      setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(20px)';
        setTimeout(() => toast.remove(), 300);
      }, 3000);
    }

    setTheme(mode) {
      document.body.setAttribute('data-theme', mode);
      Utils.Storage.set('uqu_theme', mode);
    }

    toggleTheme() {
      const current = document.body.getAttribute('data-theme') || 'auto';
      const next = current === 'dark' ? 'light' : 'dark';
      this.setTheme(next);
      this.showToast(`تم تغيير الوضع إلى: ${next === 'dark' ? 'الليلي' : 'النهاري'}`);
    }

    initScrollObserver() {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('animate-in');
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.1 }
      );

      Utils.$$('.animate-block').forEach((el) => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(20px)';
        el.style.transition = 'opacity 0.6s ease-out, transform 0.6s ease-out';
        el.classList.add('observe-me');
        observer.observe(el);
      });

      const style = document.createElement('style');
      style.textContent = `.animate-in { opacity: 1 !important; transform: translateY(0) !important; }`;
      document.head.appendChild(style);
    }
  }
// =================================================================
// 3. DASHBOARD CONTROLLER (مرتبط بالبروفايل والخطة والمهام)
// =================================================================

class DashboardController {
  constructor() {
    const page = document.body?.dataset?.page;
    if (page !== 'dashboard') return;

    // 1) قراءة من طبقة الأكشنز الموحدة أولاً
    // البروفايل ممكن يأتي من UQUActions أو من التخزين
    if (window.UQUActions && typeof window.UQUActions.getProfile === 'function') {
      this.profile = window.UQUActions.getProfile();
    } else {
      this.profile = Utils.Storage.get('uqu_profile_v2', null);
    }

    // 👈 مهم: الخطة نأخذها دائماً من localStorage (نفس ما تستخدم صفحة البلان)
    const rawPlan = Utils.Storage.get('uqu_plan_v5', null);
    this.planState = rawPlan || { plan: [], tasks: [], weeks: 0 };

    this.refs = {
      currentGpa:   Utils.$('#dashCurrentGpa'),
      gpaDelta:     Utils.$('#dashGpaDelta'),
      expectedGpa:  Utils.$('#dashExpectedGpa'),
      expectedHint: Utils.$('#dashExpectedHint'),
      hoursValue:   Utils.$('#dashHoursValue'),
      hoursText:    Utils.$('#dashHoursText'),
      alertsCount:  Utils.$('#dashAlertsCount'),
      alertsText:   Utils.$('#dashAlertsText'),
      courseGoals:  Utils.$('#dashCourseGoals'),
      upcomingList: Utils.$('#dashUpcomingList'),
      yearSpan:     Utils.$('#year')
    };

    this.initOverview();
    this.initUpcoming();
    this.initGoals();
    this.initChart();

    if (this.refs.yearSpan) {
      this.refs.yearSpan.textContent = new Date().getFullYear();
    }
  }

  // ----------------- كروت المعدل + الساعات + التنبيهات -----------------

  initOverview() {
    const goals = this.profile?.goals || {};
    const currentGpa = goals.currentGpa ?? null;
    const targetGpa  = goals.targetGpa  ?? null;

    // المعدل الحالي
    if (this.refs.currentGpa) {
      this.refs.currentGpa.textContent =
        currentGpa != null && !Number.isNaN(currentGpa)
          ? Number(currentGpa).toFixed(2)
          : '—';
    }

    // المعدل المتوقع
    if (this.refs.expectedGpa) {
      const exp =
        targetGpa != null && !Number.isNaN(targetGpa)
          ? targetGpa
          : currentGpa;
      this.refs.expectedGpa.textContent =
        exp != null && !Number.isNaN(exp) ? Number(exp).toFixed(2) : '—';
    }

    // الفرق بين الحالي والهدف
    if (this.refs.gpaDelta) {
      if (currentGpa != null && targetGpa != null) {
        const diff = targetGpa - currentGpa;
        if (Math.abs(diff) < 0.01) {
          this.refs.gpaDelta.style.color = 'var(--muted)';
          this.refs.gpaDelta.textContent = 'هدفك يساوي تقريبًا معدلك الحالي.';
        } else if (diff > 0) {
          this.refs.gpaDelta.style.color = 'var(--success)';
          this.refs.gpaDelta.textContent =
            `تحتاج لرفع معدلك بحوالي +${diff.toFixed(2)} نقطة خلال هذا الفصل.`;
        } else {
          this.refs.gpaDelta.style.color = 'var(--accent-2)';
          this.refs.gpaDelta.textContent =
            `أنت أعلى من الهدف بحوالي ${Math.abs(diff).toFixed(2)} نقطة.`;
        }
      } else {
        this.refs.gpaDelta.style.color = 'var(--muted)';
        this.refs.gpaDelta.textContent =
          'أدخل معدلك الحالي والهدف من صفحة البروفايل / صفحة المعدل.';
      }
    }

    if (this.refs.expectedHint) {
      if (targetGpa != null) {
        this.refs.expectedHint.textContent =
          'تم احتساب المعدل المتوقع من هدفك في البروفايل.';
      } else {
        this.refs.expectedHint.textContent =
          'حدد المعدل المستهدف في البروفايل ليظهر هنا.';
      }
    }

    // ساعات الخطة من uqu_plan_v5 / UQUActions
    const { totalHours, weeks } = this.computePlanHours();
    if (this.refs.hoursValue) {
      this.refs.hoursValue.textContent = totalHours.toFixed(1);
    }
    if (this.refs.hoursText) {
      if (!this.planState || !this.planState.plan || !this.planState.plan.length) {
        this.refs.hoursText.textContent =
          'لا توجد خطة حتى الآن. أنشئ خطة من صفحة الخطة الدراسية.';
      } else {
        this.refs.hoursText.textContent =
          `إجمالي الساعات المجدولة خلال ${weeks || 1} أسبوع/أسابيع.`;
      }
    }

    // تنبيهات: اختبارات خلال 7 أيام قادمة (من البروفايل)
    const examsInfo = this.computeUpcomingExams();
    if (this.refs.alertsCount) {
      this.refs.alertsCount.textContent = examsInfo.count.toString();
    }
    if (this.refs.alertsText) {
      if (!examsInfo.count) {
        this.refs.alertsText.textContent = 'لا توجد اختبارات خلال 7 أيام قادمة.';
      } else if (examsInfo.nearestDiffDays === 0) {
        this.refs.alertsText.textContent =
          'لديك اختبار اليوم! راجع خطة المذاكرة.';
      } else {
        this.refs.alertsText.textContent =
          `هناك ${examsInfo.count} اختبار/اختبارات خلال 7 أيام. أقربها بعد ${examsInfo.nearestDiffDays} يوم.`;
      }
    }
  }

  computePlanHours() {
    const state = this.planState;
    if (!state || !state.plan || !state.plan.length) {
      return { totalHours: 0, weeks: state?.weeks || 0 };
    }

    let totalMins = 0;
    state.plan.forEach((t) => {
      const from = t.time;
      const to   = t.timeEnd || t.time;
      if (!from || !to) return;
      const [h1, m1] = from.split(':').map(Number);
      const [h2, m2] = to.split(':').map(Number);
      const startM = h1 * 60 + m1;
      const endM   = h2 * 60 + m2;
      if (endM > startM) totalMins += (endM - startM);
    });

    return { totalHours: totalMins / 60, weeks: this.planState.weeks || 0 };
  }

  computeUpcomingExams() {
    const courses = this.profile?.courses || [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let count = 0;
    let nearestDiffDays = null;

    courses.forEach((c) => {
      if (!c.examDate) return;
      const d = new Date(c.examDate + 'T00:00:00');
      const diffDays = Math.round(
        (d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (diffDays >= 0 && diffDays <= 7) {
        count++;
      }
      if (diffDays >= 0) {
        if (nearestDiffDays === null || diffDays < nearestDiffDays) {
          nearestDiffDays = diffDays;
        }
      }
    });

    return { count, nearestDiffDays };
  }

  // ----------------- أهداف المواد من البروفايل -----------------

  initGoals() {
    const container = this.refs.courseGoals;
    if (!container) return;

    const courses = this.profile?.courses || [];
    container.innerHTML = '';

    if (!courses.length) {
      container.innerHTML =
        '<p class="muted" style="font-size:0.85rem;">أضف موادك وأهداف التقدم من صفحة البروفايل ليتم عرضها هنا.</p>';
      return;
    }

    // نرتب المواد بالأقل تقدماً (الأهم أولاً)
    const sorted = [...courses].sort((a, b) => {
      const aProg = a.currentProgress || 0;
      const bProg = b.currentProgress || 0;
      return aProg - bProg;
    });

    sorted.slice(0, 4).forEach((c) => {
      const current = Math.max(
        0,
        Math.min(100, parseFloat(c.currentProgress) || 0)
      );
      const target = Math.max(
        current,
        Math.min(100, parseFloat(c.targetProgress) || 100)
      );
      const pct = target > 0 ? (current / target) * 100 : current;

      const wrapper = document.createElement('div');

      const header = document.createElement('div');
      header.style.display = 'flex';
      header.style.justifyContent = 'space-between';
      header.style.marginBottom = '8px';
      header.style.fontWeight = '600';

      const nameSpan = document.createElement('span');
      nameSpan.textContent = c.name || 'مقرر بدون اسم';

      const valSpan = document.createElement('span');
      valSpan.style.color = 'var(--accent)';
      valSpan.textContent = `${Math.round(current)}%`;

      header.appendChild(nameSpan);
      header.appendChild(valSpan);

      const barOuter = document.createElement('div');
      barOuter.style.height = '8px';
      barOuter.style.background = 'var(--border)';
      barOuter.style.borderRadius = '99px';
      barOuter.style.overflow = 'hidden';

      const barInner = document.createElement('div');
      barInner.style.height = '100%';
      barInner.style.width = `${Math.max(5, Math.min(100, pct))}%`;
      barInner.style.background = 'var(--accent)';
      barInner.style.borderRadius = '99px';

      barOuter.appendChild(barInner);
      wrapper.appendChild(header);
      wrapper.appendChild(barOuter);

      container.appendChild(wrapper);
    });
  }

  // ----------------- مهام قادمة من خطة المذاكرة -----------------
  // تعتمد على state.plan الذي يولّده initPlanPage الجديد
// داخل DashboardController class ...

initUpcoming() {
  const list = this.refs.upcomingList;
  if (!list) return;

  list.innerHTML = '';

  const state = this.planState;
  if (!state || !state.plan || !state.plan.length) {
    list.innerHTML =
      '<li class="muted" style="font-size:0.85rem;">لا توجد مهام مجدولة بعد. أنشئ خطة من صفحة الخطة أو عبر الدردشة.</li>';
    return;
  }

  const now = new Date();
  // لا نصفر الثواني هنا لكي نكون دقيقين، لكن للمقارنة العامة لا بأس

  // فلترة وترتيب المهام
  const futureTasks = state.plan
    .map((t) => {
      let effectiveDateStr = t.date;
      let effectiveTimeStr = t.time;

      // لو المهمة يدوية وعندها موعد تسليم/اختبار نستخدم الـ deadline
      if (t.kind === 'manual' && t.deadlineDate) {
        effectiveDateStr = t.deadlineDate;
        effectiveTimeStr = t.deadlineTime || t.time;
      }

      if (!effectiveDateStr || !effectiveTimeStr) return null;

      const dt = new Date(effectiveDateStr + 'T' + effectiveTimeStr + ':00');
      return {
        ...t,
        _dt: dt,
        _isDeadline: !!t.deadlineDate
      };
    })
    .filter((t) => {
      if (!t) return false;
      if (t._dt < now) return false;
      const diffMs = t._dt.getTime() - now.getTime();
      const diffDays = diffMs / (1000 * 60 * 60 * 24);
      // 👇 فقط ما هو خلال 7 أيام قادمة
      return diffDays <= 7;
    })
    .sort((a, b) => a._dt - b._dt)
    .slice(0, 4);


  if (!futureTasks.length) {
    list.innerHTML =
      '<li class="muted" style="font-size:0.85rem;">لا توجد مهام مستقبلية قادمة قريباً.</li>';
    return;
  }

  futureTasks.forEach((t) => {
    const li = document.createElement('li');
    li.style.display = 'flex';
    li.style.justifyContent = 'space-between';
    li.style.alignItems = 'center';
    li.style.padding = '10px';
    li.style.background = 'var(--bg)';
    li.style.borderRadius = '12px';
    li.style.marginBottom = '8px';
    li.style.border = '1px solid var(--border)';

    // الجانب الأيمن (اللون والعنوان)
    const left = document.createElement('div');
    left.style.display = 'flex';
    left.style.gap = '10px';
    left.style.alignItems = 'center';

    const dot = document.createElement('span');
    dot.style.width = '10px';
    dot.style.height = '10px';
    dot.style.borderRadius = '50%';
    dot.style.background = t.courseColor || 'var(--accent)';
    // تغيير شكل النقطة إذا كانت واجب أو اختبار
    if (t.type === 'exam' || t.type === 'project') {
       dot.style.borderRadius = '2px'; // مربع للمشاريع
    }

    const infoDiv = document.createElement('div');
    infoDiv.style.display = 'flex';
    infoDiv.style.flexDirection = 'column';

    const title = document.createElement('span');
    title.style.fontSize = '0.9rem';
    title.style.fontWeight = '600';
    title.textContent = t.title || t.courseName || 'مهمة';

    const subTitle = document.createElement('span');
    subTitle.style.fontSize = '0.75rem';
    subTitle.style.color = 'var(--muted)';
    // عرض نوع المهمة
    const typeAr = t.type === 'exam' ? 'اختبار' : t.type === 'assignment' ? 'واجب' : t.type === 'project' ? 'مشروع' : 'مذاكرة';
    subTitle.textContent = t._isDeadline ? `تسليم/موعد: ${typeAr}` : typeAr;

    infoDiv.appendChild(title);
    infoDiv.appendChild(subTitle);

    left.appendChild(dot);
    left.appendChild(infoDiv);

    // الجانب الأيسر (الوقت المتبقي أو التاريخ)
    const right = document.createElement('div');
    right.style.textAlign = 'left';
    
    const dateOptions = { weekday: 'short', month: 'short', day: 'numeric' };
    const dateText = t._dt.toLocaleDateString('ar-SA', dateOptions);
    const timeText = t._dt.toLocaleTimeString('ar-SA', { hour: '2-digit', minute:'2-digit' });

    // حساب الفرق بالأيام
    const diffTime = Math.abs(t._dt - now);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
    
    let badgeColor = 'var(--muted)';
    let badgeText = dateText;

    if (diffDays <= 1) {
        badgeText = 'اليوم/غداً';
        badgeColor = 'var(--danger)';
    } else if (diffDays <= 3) {
        badgeColor = 'var(--accent)';
    }

    right.innerHTML = `
        <div style="font-size:0.8rem; font-weight:bold; color:${badgeColor}">${badgeText}</div>
        <div style="font-size:0.7rem; color:var(--muted)">${timeText}</div>
    `;

    li.appendChild(left);
    li.appendChild(right);

    list.appendChild(li);
  });
}

  // ----------------- رسم مخطط المعدل -----------------

  initChart() {
    const placeholder = Utils.$('.chart-placeholder');
    if (!placeholder) return;

    placeholder.innerHTML = '';
    const canvas = document.createElement('canvas');
    placeholder.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr  = window.devicePixelRatio || 1;
      const rect = canvas.parentElement.getBoundingClientRect();
      canvas.width  = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width  = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.renderChart(ctx, rect.width, rect.height);
    };

    resize();
    window.addEventListener('resize', Utils.debounce(resize, 200));
  }

  renderChart(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);

    const goals   = this.profile?.goals || {};
    const current = goals.currentGpa || 3.5;
    const target  = goals.targetGpa  || current;

    // نولّد نقاط بسيطة تمثل تطور المعدل نحو الهدف
    const dataPoints = [];
    const baseStart = Math.max(1.5, current - 0.6);
    dataPoints.push(baseStart);
    dataPoints.push(baseStart + 0.15);
    dataPoints.push(baseStart + 0.25);
    dataPoints.push(current - 0.05);
    dataPoints.push(current);
    dataPoints.push(current + (target - current) * 0.4);
    dataPoints.push(current + (target - current) * 0.7);
    dataPoints.push(target);

    const maxVal = 5;
    const padTop = 20;
    const usableH = h - padTop - 10;
    const stepX = w / (dataPoints.length - 1);

    // تعبئة متدرجة
    const gradient = ctx.createLinearGradient(0, padTop, 0, h);
    gradient.addColorStop(0, 'rgba(99, 102, 241, 0.4)');
    gradient.addColorStop(1, 'rgba(99, 102, 241, 0.0)');

    ctx.beginPath();
    ctx.moveTo(0, h);
    dataPoints.forEach((pt, i) => {
      const x = i * stepX;
      const y = padTop + (1 - pt / maxVal) * usableH;
      ctx.lineTo(x, y);
    });
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    // الخط
    ctx.beginPath();
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    dataPoints.forEach((pt, i) => {
      const x = i * stepX;
      const y = padTop + (1 - pt / maxVal) * usableH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // النقاط
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#6366f1';
    dataPoints.forEach((pt, i) => {
      const x = i * stepX;
      const y = padTop + (1 - pt / maxVal) * usableH;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  }
}

// =================================================================
// 4. CHAT CONTROLLER (SMART LOCAL BRAIN v4.0 + UQUActions)
// =================================================================

class ChatController {
  constructor() {
    const page = document.body?.dataset?.page;
    if (page !== 'chat') return;

    this.input   = Utils.$('#chatInput');
    this.sendBtn = Utils.$('#sendMsg');
    this.box     = Utils.$('#chatBox');
    this.typing  = Utils.$('#typing');
    this.chips   = Utils.$('#quickChips');

    // 🧠 تحميل السياق من التخزين (نفس السابق)
    this.profile   = Utils.Storage.get('uqu_profile_v2', null);
    this.planState = Utils.Storage.get('uqu_plan_v5', null);

    this.studentName  = this.profile?.basic?.name  || null;
    this.studentMajor = this.profile?.basic?.major || null;

    // حالة المحادثة (للتدفق التفاعلي مثل احسب معدلي)
    this.flowState = {
      current: null,      // 'gpa_collect' مثلاً
      gpaDraft: []        // { courseName, score }
    };

    // 🧠 دماغ يعتمد على Regex
    this.brainRegex = this.initBrain();

    this.defaultResponses = [
      'سؤال جميل 🤔 حاول توضّحه أكثر أو تربطه بموادك / جدولك.',
      'ممكن توضح سؤالك أكثر: هل تقصد الخطة، المعدل، أو القاعات؟',
      'أنا أشتغل على بيانات بروفايلك وخطتك. جرّب تسأل: “إيش عندي اليوم؟” أو “هل عندي اختبار قريب؟”.',
      'لو كان سؤالك عن الجامعة أو الدراسة، حاول تذكر اسم المادة أو نوع الاختبار.'
    ];

    this.bindEvents();
  }

  // =========================================================
  // 0) إعداد الدماغ المعتمد على Regex
  // =========================================================
  initBrain() {
    return [
      {
        pattern: /(سلام|هلا|مرحبا|اهلا|أهلا|هاي)/i,
        reply: () => {
          const greet = this.getGreetingByTime();
          const base = this.studentName
            ? `${greet} ${this.studentName}! 🌹`
            : `${greet} يا هلا! 🌹`;
          const options = [
            `${base} كيف أقدر أساعدك اليوم؟`,
            `${base} جاهز نرتب دراستك وجدولك.`,
            'وعليكم السلام! نورت المساعد الأكاديمي 👋'
          ];
          return this.pick(options);
        }
      },
      {
        pattern: /(شكرا|تسلم|يعطيك العافيه|يعطيك العافية|ما قصرت|ثانك)/i,
        reply: () => this.pick([
          'على الرحب والسعة! هذا واجبي 🫡',
          'الله يعافيك! إذا عندك أي سؤال ثاني أنا حاضر.',
          'بالخدمة دائماً، وموفّق في دراستك 🤍'
        ])
      },
      {
        pattern: /(من انت|مين انت|عرف بنفسك|اسمك)/i,
        reply: () => this.pick([
          'أنا <strong>المساعد الأكاديمي الذكي</strong>، أستخدم بيانات البروفايل والخطة عشان أساعدك تنظم دراستك.',
          'أنا مساعد مبني على الذكاء الاصطناعي، ومربوط بنظامك الأكاديمي المحلي. قريباً أرتبط مباشرةً بـ API من OpenAI لأجاوب على أسئلتك العلمية بالتفصيل.'
        ])
      },
      {
        pattern: /(معدل|gpa|احسب معدلي|كم معدلي|حساب المعدل)/i,
        reply: () => this.startGpaFlow()
      },
      {
        pattern: /(قاعة|مبنى|مكان|وين القاعه|وين القاعة|موقع القاعة)/i,
        reply: () => this.pick([
          'للعثور على أي قاعة، افتح صفحة <strong><a href="locations.html">مواقع القاعات</a></strong> واكتب رقم القاعة مثل 21-0.534.',
          'صفحة <strong><a href="locations.html">القاعات</a></strong> فيها خريطة بسيطة تساعدك توصل لقاعة محاضرتك.',
          'لو عطيتني رقم القاعة هنا، أقدر أوضح لك وصفاً عامّاً، لكن التحديد الدقيق بيكون من صفحة القاعات.'
        ])
      },
      {
        pattern: /(خطة|خطة دراسيه|خطة دراسية|مذاكرة|تنظيم وقت|جدول مذاكرة)/i,
        reply: () => this.pick([
          'أفضل طريقة هي تستخدم صفحة <strong><a href="plan.html">الخطة الدراسية</a></strong> المبنية على بروفايلك الذكي.',
          'الخطة تعتمد على أوقات فراغك وموادك. تأكد أولاً أن البروفايل مكتمل، ثم اضغط توليد الخطة من صفحة الخطة.',
          'أقدر ألخّص لك الخطة هنا في الشات (مثل: “إيش عندي اليوم؟”)، لكن التعديل الأساسي يكون من صفحة الخطة.'
        ])
      }
    ];
  }

  // =========================================================
  // 1) ربط الأحداث
  // =========================================================
  bindEvents() {
    if (this.sendBtn) {
      this.sendBtn.addEventListener('click', () => this.handleSend());
    }

    if (this.input) {
      this.input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.handleSend();
        }
      });

      this.input.addEventListener('input', function () {
        this.style.height = 'auto';
        this.style.height = this.scrollHeight + 'px';
        if (this.value === '') this.style.height = 'auto';
      });
    }

    if (this.chips) {
      this.chips.addEventListener('click', (e) => {
        if (e.target.classList.contains('suggestion-pill')) {
          const txt = e.target.textContent.replace(/[\u{1F600}-\u{1F6FF}]/gu, '').trim();
          this.handleSend(txt);
        }
      });
    }
  }

  // =========================================================
  // 2) إضافة رسائل للواجهة
  // =========================================================
  addMessage(text, role) {
    if (!this.box) return;
    const row = Utils.createElement(
      'div',
      `msg-row ${role === 'user' ? 'me' : 'bot'}`
    );
    const avatar =
      role === 'user'
        ? '<div class="avatar user-avatar">👤</div>'
        : '<div class="avatar bot-avatar">🤖</div>';

    row.innerHTML = `
      ${avatar}
      <div class="bubble">${text}</div>
    `;

    this.box.appendChild(row);
    this.box.scrollTo({ top: this.box.scrollHeight, behavior: 'smooth' });
  }

  // =========================================================
  // 3) إرسال الرسالة
  // =========================================================
  handleSend(textOverride = null) {
    if (!this.input) return;
    const val = textOverride || this.input.value.trim();
    if (!val) return;

    this.addMessage(val, 'user');
    this.input.value = '';
    this.input.style.height = 'auto';

    if (this.typing) {
      this.typing.style.display = 'flex';
      this.box.appendChild(this.typing);
      this.box.scrollTop = this.box.scrollHeight;
    }

    const delay = Math.floor(Math.random() * 800) + 700;

    setTimeout(() => {
      if (this.typing) this.typing.style.display = 'none';
      const reply = this.analyzeAndReply(val);
      this.addMessage(reply, 'bot');
    }, delay);
  }

  // =========================================================
  // 4) تحليل السؤال والرد (Intents + Flows + Brain + Default)
  // =========================================================
  analyzeAndReply(input) {
    const raw = (input || '').trim();
    const normalized = this.normalizeText(raw);

    // تحديث البيانات من التخزين كل مرة (لو تغيّر شيء من صفحات ثانية)
    this.profile   = Utils.Storage.get('uqu_profile_v2', null);
    this.planState = Utils.Storage.get('uqu_plan_v5', null);

    // 1) لو في Flow نشط (مثل جمع درجات المعدل)
    const flowReply = this.handleActiveFlow(normalized, raw);
    if (flowReply) return flowReply;

    // 2) Intents خاصة بالخطة والجدول
    if (this.isTodayPlanIntent(normalized)) {
      return this.replyTodaySessions();
    }

    if (this.isTomorrowPlanIntent(normalized)) {
      return this.replyTomorrowSessions();
    }

    if (this.isWeekOverviewIntent(normalized)) {
      return this.replyWeekOverview();
    }

    if (this.isNextSessionIntent(normalized)) {
      return this.replyNextSession();
    }

    if (this.isUpcomingExamsIntent(normalized)) {
      return this.replyUpcomingExams();
    }

    if (this.isProfileSummaryIntent(normalized)) {
      return this.replyProfileSummary();
    }

    // 3) Intents تفعل أفعال حقيقية عبر UQUActions
    const actionReply = this.handleActionIntents(normalized, raw);
    if (actionReply) return actionReply;

    // 4) دماغ Regex عام
    for (const rule of this.brainRegex) {
      if (rule.pattern?.test(normalized)) {
        return typeof rule.reply === 'function'
          ? rule.reply()
          : rule.reply;
      }
    }

    // 5) لا يوجد تطابق → رد افتراضي
    return this.pick(this.defaultResponses);
  }

  // =========================================================
  // 5) Intents بسيطة
  // =========================================================
  isTodayPlanIntent(text) {
    return /ايش عندي اليوم|وش عندي اليوم|جدولي اليوم|اليوم عندي ايش|اليوم ش عندي/.test(text);
  }

  isTomorrowPlanIntent(text) {
    return /بكرا ايش عندي|بكره ايش عندي|غدا ايش عندي|غداً ايش عندي|جدولي بكره|جدولي بكرا/.test(text);
  }

  isWeekOverviewIntent(text) {
    return /هذا الاسبوع|هذا الأسبوع|الاسبوع هذا|الأسبوع هذا|جدول الاسبوع|خطة الاسبوع/.test(text);
  }

  isNextSessionIntent(text) {
    return /ايش بعد شوي|وش بعد شوي|الجلسة الجاية|المحاضرة الجاية|وش التالي|ايش التالي/.test(text);
  }

  isUpcomingExamsIntent(text) {
    return /(اختبار|امتحان).*(قريب|الاسبوع|الأسبوع|جاي|جاية)/.test(text);
  }

  isProfileSummaryIntent(text) {
    return /(بروفايل|ملفي|بياناتي|ملخص البروفايل)/.test(text);
  }

  // =========================================================
  // 6) Intents تنفّذ أفعال (UQUActions)
  // =========================================================
  handleActionIntents(normalized, raw) {
    // ❗ إذا ما فيه UQUActions (ملف ما تحمّل)
    if (!window.UQUActions) return null;

    // 6.1 سوي لي خطة دراسية
    if (/سوي لي خطة|سويلي خطة|ابغى خطة دراسية|ابغا خطة دراسية|ابي خطة دراسية|سوي خطة دراسية/.test(normalized)) {
      const planState = window.UQUActions.generatePlanFromProfile();
      const count = (planState.plan || []).length;

      if (!count) {
        return 'حاولت أنشئ خطة من البروفايل، لكن ما لقيت مواد أو بيانات كافية. تأكد إنك عبّيت البروفايل ثم جرّب مرة ثانية من صفحة <strong><a href="profile.html">البروفايل</a></strong>.';
      }

      const first = planState.plan[0];
      const firstDay  = first?.day || 'اليوم الأول';
      const firstDate = first?.date || '';
      const greet = this.getGreetingByTime();

      return `${greet}! ✅ أنشأت لك خطة دراسية ذكية من بروفايلك.<br>
عدد جلسات المذاكرة في الخطة: <strong>${count}</strong> جلسة.<br>
أول جلسة عندك في: <strong>${firstDay}</strong> (${firstDate}) — ${first.time || ''}.<br><br>
تقدر تشوف الجدول كامل وتعدّل عليه من صفحة <strong><a href="plan.html">الخطة الدراسية</a></strong>.`;
    }

    // 6.2 تسجيل درجة: "جبت 85 في قواعد البيانات" أو "جبت في قواعد البيانات 85"
    const pattern1 = /جبت\s+(\d{1,3})\s+في\s+(.+)/;      // جبت 85 في قواعد البيانات
    const pattern2 = /جبت\s+في\s+(.+?)\s+(\d{1,3})/;     // جبت في قواعد البيانات 85

    let m = pattern1.exec(raw);
    if (!m) m = pattern2.exec(raw);

    if (m) {
      const score = pattern1.test(raw) ? m[1] : m[2];
      const courseName = pattern1.test(raw) ? m[2].trim() : m[1].trim();

      const result = window.UQUActions.recordGrade({
        courseName,
        score: Number(score)
      });

      if (!result.ok) {
        return `حاولت أسجّل درجة <strong>${score}</strong> للمادة <strong>${courseName}</strong> لكن ما وجدتها في بروفايلك 😕<br>تأكد إن اسم المادة في البروفايل مطابق تماماً، ثم جرّب مرة ثانية.`;
      }

      const gpaTxt = result.gpa
        ? result.gpa.toFixed(2)
        : 'غير محسوب';

      return `تم ✅ تسجيل درجة <strong>${score}</strong> للمادة <strong>${result.course.name}</strong> في بروفايلك.<br>المعدل التقريبي الحالي (من 5): <strong>${gpaTxt}</strong>.<br>تقدر تشوف المواد والدرجات من صفحة <strong><a href="dashboard.html">الداشبورد</a></strong> أو صفحة <strong><a href="profile.html">البروفايل</a></strong>.`;
    }

    // 6.3 نية "أبغى أذاكر يوم الخميس الساعة 5" → إضافة جلسة في الخطة
    if (/بذاكر|ابذاكر|ذاكر/.test(normalized)) {
      const dayMatch = /(الاحد|الأحد|الاثنين|الإثنين|الثلاثاء|الاربعاء|الأربعاء|الخميس|الجمعة|السبت)/.exec(normalized);
      const timeMatch = /(\d{1,2})(?::(\d{1,2}))?\s*(ص|م|am|pm)?/.exec(normalized);

      if (dayMatch && timeMatch) {
        const dayWord = dayMatch[1];
        let hour = parseInt(timeMatch[1], 10);
        const min  = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
        const suffix = (timeMatch[3] || '').toLowerCase();

        // تحويل 12h → 24h بسيط
        if (suffix === 'م' || suffix === 'pm') {
          if (hour < 12) hour += 12;
        } else if (suffix === 'ص' || suffix === 'am') {
          if (hour === 12) hour = 0;
        }

        const timeStr = this.pad2(hour) + ':' + this.pad2(min);

        // تاريخ أول يوم قادم من هذا اليوم
        const targetDate = this.getNextWeekdayDate(dayWord);
        const isoDate = this.toISODate(targetDate);

        const session = window.UQUActions.addStudySession({
          date: isoDate,
          time: timeStr,
          courseId: null,
          courseName: 'جلسة مذاكرة عامة',
          place: 'غير محدد'
        });

        return `جميل 👌 أضفت لك جلسة مذاكرة يوم <strong>${session.day}</strong> ${session.date} الساعة <strong>${session.time}</strong> في الخطة الدراسية.<br>تقدر تعدّل المادة والمكان من صفحة <strong><a href="plan.html">الخطة</a></strong>.`;
      }
    }

    return null;
  }

  // =========================================================
  // 7) Flows تفاعلية (مثل احسب معدلي)
  // =========================================================
startGpaFlow() {
  this.flowState.current   = 'gpa_collect';
  this.flowState.gpaBuffer = '';

  return `تمام ✅ نقدر نحسب معدل <strong>متوقّع</strong> من درجاتك المتوقعة في المواد.<br><br>
أنا أستخدم <strong>عدد الساعات لكل مادة من البروفايل</strong>، لذلك تأكد إن موادك وساعاتها مسجّلة هناك.<br><br>
اكتب المواد سطر سطر بهذا الشكل:<br>
<code>برمجة 1: 95</code><br>
<code>قواعد البيانات: 85</code><br><br>
تقدر تكتبهم في أكثر من رسالة أو في رسالة واحدة مفصولة بـ <code>|</code> أو بالفواصل.<br>
وعندما تخلص اكتب كلمة <strong>احسب</strong> أو <strong>خلصت</strong>.`;
}


  handleActiveFlow(normalized, raw) {
    if (this.flowState.current === 'gpa_collect') {

      this.flowState.gpaBuffer =
        (this.flowState.gpaBuffer || '') + '\n' + raw.trim();

      const wantCalc = /احسب|خلصت|احسب المعدل|احسبه/.test(normalized);
      const items = this.parseGpaLines(this.flowState.gpaBuffer);

      // لو طلب الحساب الآن
      if (wantCalc) {
        if (!window.UQUActions) {
          this.flowState.current = null;
          this.flowState.gpaBuffer = '';
          return 'حالياً ما أقدر أحسب المعدل لأن طبقة الأفعال (UQUActions) غير متوفرة في الصفحة.';
        }

        if (!items.length) {
          this.flowState.current = null;
          this.flowState.gpaBuffer = '';
          return 'ما استقبلت أي مواد أو درجات 😅 اكتب مثلاً: <code>برمجة 1: 95</code> ثم كرر لباقي المواد.';
        }

        const result = window.UQUActions.predictGpaWithHypotheticalScores(items);

        this.flowState.current   = null;
        this.flowState.gpaBuffer = '';

        if (!result.hours || result.hours <= 0) {
          return `ما قدرت أحسب المعدل لأن ما عندي مواد كافية في <strong>البروفايل</strong> مع عدد الساعات والدرجات 👀<br>
تأكد إنك ضفت موادك (اسم المادة + عدد الساعات) من صفحة <strong><a href="profile.html">البروفايل</a></strong>، وبعدين ارجع وجرّب "احسب معدلي" مرة ثانية.`;
        }

        const gpa = result.gpa || 0;
        const gpaTxt = gpa.toFixed(2);

        let msg = `حسب الدرجات اللي كتبتها، وبالاعتماد على <strong>عدد الساعات المسجّلة لموادك في البروفايل</strong>، فالمعدل <strong>المتوقَّع</strong> (من 5) هو: <strong>${gpaTxt}</strong>.<br><br>`;
        msg += 'تقدر تثبّت الدرجات فعلياً في البروفايل من صفحة <strong><a href="dashboard.html">الداشبورد</a></strong> أو صفحة <strong><a href="profile.html">البروفايل</a></strong>.';

        return msg;
      } // 👈 هذا القوس كان ناقص

      // لسه ما قال احسب → نأكد إننا فهمنا على الأقل مادة واحدة
      if (!items.length) {
        return 'ما استقبلت أي مادة بصيغة صحيحة 😅 حاول تكتب بالشكل: <code>برمجة 1: 95</code> أو افصل بين المواد بـ "|" .';
      }

      // عندنا مواد لكن ما طلب الحساب بعد
      const last = items[items.length - 1];
      return `تمام ✅ أضفت:<br><strong>${last.courseName}</strong> = <strong>${last.score}</strong>.<br>أضف باقي المواد أو اكتب <strong>احسب</strong> لما تخلص.`;
    }

    return null;
  }


  // =========================================================
  // 8) أدوات مساعدة (Normalize + وقت + تواريخ)
  // =========================================================
    // ---------- تحليل درجات المواد من نص (سطر واحد أو عدة أسطر) ----------
  parseGpaLines(rawText) {
    if (!rawText) return [];

    // نحول الفواصل و | إلى أسطر
    let text = rawText
      .replace(/[\u200f\u200e]/g, '')      // remove RTL marks
      .replace(/[،;,|]/g, '\n');           // كل فاصل يصبح سطر جديد

    const lines = text
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean)
      .filter((l) => !/^(احسب|خلصت|احسب المعدل|احسبه)$/i.test(l));

    const items = [];
    const re = /^(.+?)\s*[:：]\s*(\d{1,3})(?:\s*%?)?$/; // "اسم المادة: 95"

    for (const line of lines) {
      const m = line.match(re);
      if (!m) continue;

      const name  = m[1].trim();
      const score = Number(m[2]);

      if (!name || isNaN(score)) continue;

      items.push({ courseName: name, score });
    }

    return items;
  }

  normalizeText(text) {
    if (!text) return '';

    let t = text;

    // إزالة التشكيل والإيموجي وبعض الرموز
    t = t.replace(/[\u0617-\u061A\u064B-\u0652]/g, ''); // تشكيل
    t = t.replace(/[\u{1F600}-\u{1F6FF}]/gu, '');        // إيموجي
    t = t.replace(/[^\w\u0600-\u06FF\s:،]/g, ' ');      // رموز غريبة
    t = t.replace(/\s+/g, ' ').trim();

    // توحيد الألف والهمزات
    t = t.replace(/[إأآا]/g, 'ا');
    t = t.replace(/ة/g, 'ه');
    t = t.replace(/ى/g, 'ي');

    // توحيد بعض العبارات العامية
    t = t.replace(/ابغا|ابغى|ابغئ/g, 'ابغى');
    t = t.replace(/ابي/g, 'ابغى');
    t = t.replace(/بكره/g, 'بكرا');

    return t.toLowerCase();
  }

  getGreetingByTime() {
    const now = new Date();
    const hour = now.getHours(); // يعتمد على توقيت المتصفح

    if (hour < 11) return 'صباح الخير';
    if (hour < 17) return 'مساء الخير';
    return 'مساء النور';
  }

  pad2(n) {
    return n.toString().padStart(2, '0');
  }

  toISODate(d) {
    return (
      d.getFullYear() +
      '-' +
      this.pad2(d.getMonth() + 1) +
      '-' +
      this.pad2(d.getDate())
    );
  }

  getNextWeekdayDate(dayWord) {
    const map = {
      'الاحد': 0, 'الأحد': 0,
      'الاثنين': 1, 'الإثنين': 1,
      'الثلاثاء': 2,
      'الاربعاء': 3, 'الأربعاء': 3,
      'الخميس': 4,
      'الجمعة': 5,
      'السبت': 6
    };

    const targetDow = map[dayWord] ?? null;
    const today = new Date();
    if (targetDow == null) return today;

    const todayDow = today.getDay();
    let diff = targetDow - todayDow;
    if (diff <= 0) diff += 7;

    const d = new Date(today);
    d.setDate(d.getDate() + diff);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  pick(arr) {
    if (!arr || !arr.length) return '';
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // =========================================================
  // 9) الدوال الخاصة بالردود المعتمدة على الخطة/البروفايل
  //    (نفس اللي كتبتها قبل + دالة nextSession الجديدة)
  // =========================================================
  replyTodaySessions() {
    if (!this.planState || !this.planState.plan || !this.planState.plan.length) {
      return 'حالياً ما عندك خطة مجدولة في النظام. افتح صفحة <strong><a href="plan.html">الخطة الدراسية</a></strong> وسوِّ جدول أولاً.';
    }

    const today = new Date();
    const iso = this.toISODate(today);

    const todaysTasks = this.planState.plan
      .filter((t) => t.date === iso)
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''));

    if (!todaysTasks.length) {
      return 'حسب الخطة الحالية، ما عندك أي جلسة مذاكرة اليوم 👌';
    }

    let msg = 'هذه جلساتك لليوم حسب الخطة:<br><br>';
    todaysTasks.forEach((t) => {
      msg += `• ${t.time} – ${t.timeEnd || ''} — <strong>${t.courseName}</strong> @ ${t.place || 'غير محدد'}<br>`;
    });

    msg += '<br>تقدر تعدّل هذه الجلسات من صفحة <strong><a href="plan.html">الخطة</a></strong>.';
    return msg;
  }

  replyTomorrowSessions() {
    if (!this.planState || !this.planState.plan || !this.planState.plan.length) {
      return 'لا توجد خطة مجدولة حالياً. أنشئ خطة من صفحة الخطة الدراسية أولاً.';
    }

    const d = new Date();
    d.setDate(d.getDate() + 1);
    const iso = this.toISODate(d);

    const tasks = this.planState.plan
      .filter((t) => t.date === iso)
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''));

    const dayText = d.toLocaleDateString('ar-SA', {
      weekday: 'long',
      month: 'short',
      day: 'numeric'
    });

    if (!tasks.length) {
      return `حسب الخطة الحالية، ما عندك جلسات مذاكرة غداً (${dayText}).`;
    }

    let msg = `هذه جلساتك غداً (${dayText}):<br><br>`;
    tasks.forEach((t) => {
      msg += `• ${t.time} – ${t.timeEnd || ''} — <strong>${t.courseName}</strong> @ ${t.place || 'غير محدد'}<br>`;
    });
    msg += '<br>لو حابّ تغيّر الأوقات، عدّلها من صفحة <strong><a href="plan.html">الخطة</a></strong>.';
    return msg;
  }

  replyWeekOverview() {
    if (!this.planState || !this.planState.plan || !this.planState.plan.length) {
      return 'لا توجد خطة مجدولة للأسبوع. ابدأ بإنشاء خطة من صفحة الخطة الدراسية.';
    }

    const today = new Date();
    const start = new Date(today);
    start.setDate(start.getDate() - start.getDay() + 0); // تقريب الأحد كبداية
    const end = new Date(start);
    end.setDate(start.getDate() + 6);

    const isoStart = this.toISODate(start);
    const isoEnd   = this.toISODate(end);

    const tasks = this.planState.plan.filter((t) => {
      if (!t.date) return false;
      return t.date >= isoStart && t.date <= isoEnd;
    });

    if (!tasks.length) {
      return 'ما في أي جلسات في هذا الأسبوع داخل الخطة الحالية.';
    }

    const perDay = {};
    tasks.forEach((t) => {
      perDay[t.day] = (perDay[t.day] || 0) + 1;
    });

    let msg = 'نظرة سريعة على هذا الأسبوع:<br><br>';
    Object.keys(perDay).forEach((day) => {
      msg += `• ${day}: ${perDay[day]} جلسة<br>`;
    });
    msg += '<br>لرؤية الجدول كاملاً، افتح صفحة <strong><a href="plan.html">الخطة</a></strong>.';
    return msg;
  }

  replyUpcomingExams() {
    const courses = this.profile?.courses || [];
    if (!courses.length) {
      return 'لا أرى أي مواد في البروفايل حالياً. أضف موادك في صفحة <strong><a href="profile.html">البروفايل</a></strong> أولاً.';
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const upcoming = [];

    courses.forEach((c) => {
      if (!c.examDate) return;
      const d = new Date(c.examDate + 'T00:00:00');
      const diffDays = Math.round(
        (d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (diffDays >= 0 && diffDays <= 30) {
        upcoming.push({ course: c, diff: diffDays, dateObj: d });
      }
    });

    if (!upcoming.length) {
      return 'حالياً لا يوجد أي اختبار نهائي مرتبط بموادك خلال 30 يوم (حسب البيانات الموجودة في البروفايل).';
    }

    upcoming.sort((a, b) => a.diff - b.diff);

    let msg = 'هذه أهم الاختبارات القادمة حسب البروفايل:<br><br>';
    upcoming.slice(0, 5).forEach((x) => {
      const dateText = x.dateObj.toLocaleDateString('ar-SA', {
        month: 'short',
        day: 'numeric',
        weekday: 'short'
      });
      if (x.diff === 0) {
        msg += `• <strong>${x.course.name}</strong> — اليوم (${dateText}) ⚠️<br>`;
      } else {
        msg += `• <strong>${x.course.name}</strong> — بعد ${x.diff} يوم (${dateText})<br>`;
      }
    });

    msg += '<br>تأكد من تواريخ الاختبارات في صفحة <strong><a href="profile.html">البروفايل</a></strong> وأضف أي مادة ناقصة.';
    return msg;
  }

  replyProfileSummary() {
    if (!this.profile) {
      return 'ما عندي بروفايل محفوظ لك حتى الآن. اذهب إلى صفحة <strong><a href="profile.html">البروفايل</a></strong> واملأ بياناتك الأساسية أولاً.';
    }

    const basic    = this.profile.basic    || {};
    const learning = this.profile.learning || {};
    const goals    = this.profile.goals    || {};
    const courses  = this.profile.courses  || [];

    let msg = 'ملخّص بروفايلك الحالي:<br><br>';

    if (basic.name)     msg += `• الاسم: <strong>${basic.name}</strong><br>`;
    if (basic.major)    msg += `• التخصص: <strong>${basic.major}</strong><br>`;
    if (basic.level)    msg += `• المستوى الدراسي: <strong>${basic.level}</strong><br>`;
    if (basic.semStart) msg += `• بداية الفصل: <strong>${basic.semStart}</strong><br>`;
    if (basic.weeks)    msg += `• مدة الفصل (أسابيع): <strong>${basic.weeks}</strong><br>`;

    if (learning.focusMinutes || learning.speed) {
      msg += '<br><strong>أسلوب التعلّم:</strong><br>';
      if (learning.focusMinutes) {
        msg += `• مدة الجلسة الواحدة: ${learning.focusMinutes} دقيقة<br>`;
      }
      if (learning.speed) {
        const speedLabel =
          learning.speed === 'fast'
            ? 'سريع'
            : learning.speed === 'slow'
            ? 'بطيء'
            : 'متوسط';
        msg += `• سرعة التعلم: ${speedLabel}<br>`;
      }
    }

    if (goals.currentGpa || goals.targetGpa) {
      msg += '<br><strong>الأهداف الدراسية:</strong><br>';
      if (goals.currentGpa) msg += `• المعدل الحالي: ${goals.currentGpa}<br>`;
      if (goals.targetGpa)  msg += `• المعدل المستهدف: ${goals.targetGpa}<br>`;
    }

    msg += `<br>عدد المواد في البروفايل: <strong>${courses.length}</strong> مادة.<br>`;
    msg += 'للتعديل، ادخل على صفحة <strong><a href="profile.html">البروفايل</a></strong>.';

    return msg;
  }

  // --------- NEW: المحاضرة / الجلسة القادمة فقط ----------
  replyNextSession() {
    const plan = this.planState?.plan || [];
    if (!plan.length) {
      return 'ما عندي أي جلسات في الخطة حالياً. أنشئ خطة من صفحة <strong><a href="plan.html">الخطة الدراسية</a></strong> أولاً.';
    }

    const now = new Date();
    let next = null;
    let nextDateObj = null;

    plan.forEach((t) => {
      if (!t.date || !t.time) return;

      const dt = new Date(`${t.date}T${t.time}:00`);
      if (dt.getTime() <= now.getTime()) return;

      if (!next || dt.getTime() < nextDateObj.getTime()) {
        next = t;
        nextDateObj = dt;
      }
    });

    if (!next) {
      return 'ما في أي جلسة قادمة في الخطة (كل الجلسات المسجّلة انتهت). جرّب تحديث الخطة أو إضافة جلسات جديدة.';
    }

    const diffMs = nextDateObj.getTime() - now.getTime();
    const diffMinutes = Math.round(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMinutes / 60);
    const remMinutes = diffMinutes % 60;

    let diffText = '';
    if (diffHours <= 0 && remMinutes <= 0) {
      diffText = 'تبدأ الآن تقريباً';
    } else if (diffHours === 0) {
      diffText = `بعد حوالي <strong>${remMinutes} دقيقة</strong>`;
    } else {
      diffText = `بعد حوالي <strong>${diffHours} ساعة و ${remMinutes} دقيقة</strong>`;
    }

    const dateText = nextDateObj.toLocaleDateString('ar-SA', {
      weekday: 'long',
      month: 'short',
      day: 'numeric'
    });

    return `الجلسة / المحاضرة القادمة عندك هي:<br><br>
• المادة: <strong>${next.courseName}</strong><br>
• اليوم: <strong>${dateText}</strong><br>
• الوقت: <strong>${next.time}</strong> ${next.timeEnd ? '– ' + next.timeEnd : ''}<br>
• المكان: ${next.place || 'غير محدد'}<br><br>
${diffText}.`;
  }
}

  // =================================================================
  // 4-b. USER LEARNING PROFILE CONTROLLER (V1 – اختياري)
  // =================================================================

  class ProfileController {
    constructor() {
      this.form = Utils.$('#profileForm');
      if (!this.form) return;

      this.inputs = {
        name: Utils.$('#profileName'),
        major: Utils.$('#profileMajor'),
        speedRadios: Utils.$$('input[name="learningSpeed"]'),
        focusMinutes: Utils.$('#focusMinutes'),
        easySlides: Utils.$('#easySlides')
      };

      this.preview = {
        easy: Utils.$('#previewEasy'),
        medium: Utils.$('#previewMedium'),
        hard: Utils.$('#previewHard')
      };

      this.state = Utils.Storage.get('uqu_profile_v1', {
        name: '',
        major: '',
        learningSpeed: 'normal',
        focusMinutes: 30,
        baseEasySlidesPerSession: 20
      });

      this.fillForm();
      this.bindEvents();
      this.updatePreview();
    }

    fillForm() {
      const p = this.state || {};
      if (this.inputs.name) this.inputs.name.value = p.name || '';
      if (this.inputs.major) this.inputs.major.value = p.major || '';
      if (this.inputs.focusMinutes) this.inputs.focusMinutes.value = p.focusMinutes || 30;
      if (this.inputs.easySlides) this.inputs.easySlides.value = p.baseEasySlidesPerSession || 20;

      if (this.inputs.speedRadios && this.inputs.speedRadios.length) {
        let selected = p.learningSpeed || 'normal';
        let anyChecked = false;
        this.inputs.speedRadios.forEach((r) => {
          if (r.value === selected) {
            r.checked = true;
            anyChecked = true;
          }
        });
        if (!anyChecked) this.inputs.speedRadios[0].checked = true;
      }
    }

    bindEvents() {
      if (this.form) {
        this.form.addEventListener('submit', (e) => {
          e.preventDefault();
          this.saveProfile();
        });
      }

      const debouncedPreview = Utils.debounce(() => this.updatePreview(), 120);

      if (this.inputs.focusMinutes) {
        this.inputs.focusMinutes.addEventListener('input', debouncedPreview);
      }
      if (this.inputs.easySlides) {
        this.inputs.easySlides.addEventListener('input', debouncedPreview);
      }
      if (this.inputs.speedRadios && this.inputs.speedRadios.length) {
        this.inputs.speedRadios.forEach((r) => r.addEventListener('change', debouncedPreview));
      }
    }

    collectProfileFromForm() {
      const speedInputs = this.inputs.speedRadios || [];
      let speed = 'normal';
      const chosen = speedInputs.find((r) => r.checked);
      if (chosen) speed = chosen.value;

      const focusMinutes = Math.max(
        15,
        parseInt(this.inputs.focusMinutes?.value) || this.state.focusMinutes || 30
      );
      const baseEasy = Math.max(
        1,
        parseInt(this.inputs.easySlides?.value) || this.state.baseEasySlidesPerSession || 20
      );

      return {
        ...this.state,
        name: this.inputs.name?.value.trim() || '',
        major: this.inputs.major?.value.trim() || '',
        learningSpeed: speed,
        focusMinutes,
        baseEasySlidesPerSession: baseEasy
      };
    }

    computeDerived(profile) {
      const minutes = profile.focusMinutes || 30;
      const easySlides = profile.baseEasySlidesPerSession || 20;

      const baseRate = minutes > 0 ? easySlides / minutes : 0.5;

      let speedFactor = 1;
      if (profile.learningSpeed === 'fast') speedFactor = 1.2;
      else if (profile.learningSpeed === 'slow') speedFactor = 0.8;

      const easyPerMin = baseRate * speedFactor;
      const mediumPerMin = easyPerMin * 0.7;
      const hardPerMin = easyPerMin * 0.5;

      let defaultProgress;
      if (profile.learningSpeed === 'fast') defaultProgress = 8;
      else if (profile.learningSpeed === 'slow') defaultProgress = 3;
      else defaultProgress = 5;

      profile.derived = {
        easySlidesPerMinute: easyPerMin,
        mediumSlidesPerMinute: mediumPerMin,
        hardSlidesPerMinute: hardPerMin,
        defaultProgressPerSession: defaultProgress
      };

      return profile;
    }

    updatePreview() {
      const draft = this.computeDerived(this.collectProfileFromForm());
      const minutes = draft.focusMinutes || 30;
      const d = draft.derived || {};

      if (this.preview.easy) {
        this.preview.easy.textContent = Math.round((d.easySlidesPerMinute || 0) * minutes);
      }
      if (this.preview.medium) {
        this.preview.medium.textContent = Math.round((d.mediumSlidesPerMinute || 0) * minutes);
      }
      if (this.preview.hard) {
        this.preview.hard.textContent = Math.round((d.hardSlidesPerMinute || 0) * minutes);
      }
    }

    saveProfile() {
      const profile = this.computeDerived(this.collectProfileFromForm());
      this.state = profile;
      Utils.Storage.set('uqu_profile_v1', profile);

      if (window.__ui && typeof window.__ui.showToast === 'function') {
        window.__ui.showToast('تم حفظ بروفايل التعلم بنجاح ✨', 'success');
      } else {
        alert('تم حفظ بروفايل التعلم بنجاح ✨');
      }
    }
  }

// =================================================================
// 5. GPA CALCULATOR CONTROLLER (SMART – Linked with Profile)
// =================================================================

class GPAController {
  constructor() {
    // 1) نحاول نقرأ بيانات محفوظة قديمة (تجارب الطالب في صفحة المعدل)
    const saved = Utils.Storage.get('gpa_data', null);

    // 2) نحاول نقرأ البروفايل من طبقة الأكشنز الموحدة أولاً
    let profile = null;
    if (window.UQUActions && typeof window.UQUActions.getProfile === 'function') {
      profile = window.UQUActions.getProfile();
    }
    // لو ما فيه UQUActions أو ما رجّع شيء → نقرأ مباشرة من localStorage
    if (!profile) {
      profile = Utils.Storage.get('uqu_profile_v2', null);
    }

    // 3) نبني الحالة
    if (profile) {
      this.state = this.buildStateFromProfile(profile, saved);
    } else if (saved) {
      // ما فيه بروفايل لكن فيه تخزين قديم
      this.state = {
        currentGPA: Number(saved.currentGPA || 0),
        earnedHours: Number(saved.earnedHours || 0),
        planHours: Number(saved.planHours || 130),
        courses: Array.isArray(saved.courses) ? saved.courses : []
      };
    } else {
      // لا بروفايل ولا تخزين قديم
      this.state = {
        currentGPA: 0,
        earnedHours: 0,
        planHours: 130,
        courses: []
      };
    }

    // 4) ربط عناصر الـ DOM
    this.dom = {
      container: Utils.$('#coursesWrap'),
      addBtn: Utils.$('#addCourse'),
      resetBtn: Utils.$('#resetBtn'),
      inputs: {
        gpa: Utils.$('#curGpa'),
        earned: Utils.$('#earnedHours'),
        plan: Utils.$('#totalPlanHours')
      },
      outputs: {
        newGpa: Utils.$('#newGpa'),
        termGpa: Utils.$('#termGpa'),
        remaining: Utils.$('#remainingHours'),
        termHours: Utils.$('#termHours'),
        totalEarned: Utils.$('#totalEarned')
      }
    };

    // لو ما فيه حاسبة في الصفحة لا نفعل شيء
    if (this.dom.container) {
      this.init();
    }
  }

  // --------------------------------------------------
  // تحويل بيانات البروفايل إلى state مناسبة للحاسبة
  // --------------------------------------------------
  buildStateFromProfile(profile, savedDraft = null) {
    const basic   = profile.basic   || {};
    const goals   = profile.goals   || {};
    const courses = profile.courses || [];

    // المعدّل الحالي
    const profileGpa =
      goals.currentGpa ??
      basic.currentGpa ??
      savedDraft?.currentGPA ??
      0;

    // الساعات المنجزة
    const profileEarned =
      goals.earnedHours ??
      basic.earnedHours ??
      savedDraft?.earnedHours ??
      0;

    // ساعات الخطة الكاملة
    const profilePlanHours =
      goals.planHours ??
      basic.planHours ??
      savedDraft?.planHours ??
      130;

    const currentGPA  = Number(profileGpa) || 0;
    const earnedHours = Number(profileEarned) || 0;
    const planHours   = Number(profilePlanHours) || 130;

    // نحول مواد البروفايل إلى مواد الحاسبة
    const mappedCourses = courses.map((c) => {
      const name  = c.name || 'مادة بدون اسم';
      const hours = Number(c.creditHours) || 3;

      // لو خزّنت درجة من 100 في البروفايل
      const score = c.currentScore ?? c.finalScore ?? null;

      let gradeValue = null;

      // أولاً نحاول نرجع الدرجة اللي كان مختارها الطالب في gpa_data القديمة (لو موجودة لنفس المادة)
      if (savedDraft && Array.isArray(savedDraft.courses)) {
        const savedMatch = savedDraft.courses.find((s) => {
          if (c.id && s.id) return s.id === s.id;
          return s.name === c.name;
        });
        if (savedMatch && typeof savedMatch.grade === 'number') {
          gradeValue = savedMatch.grade;
        }
      }

      // ما لقينا درجة محفوظة → نحول من 100 إلى 5
      if (gradeValue == null) {
        if (score != null) {
          if (window.UQUGpaCalculator && typeof window.UQUGpaCalculator.scoreToPoints === 'function') {
            gradeValue = window.UQUGpaCalculator.scoreToPoints(score);
          } else {
            // سلم بديل بسيط
            const s = Number(score) || 0;
            if (s >= 95) gradeValue = 5.0;
            else if (s >= 90) gradeValue = 4.75;
            else if (s >= 85) gradeValue = 4.5;
            else if (s >= 80) gradeValue = 4.0;
            else if (s >= 75) gradeValue = 3.5;
            else if (s >= 70) gradeValue = 3.0;
            else if (s >= 65) gradeValue = 2.5;
            else if (s >= 60) gradeValue = 2.0;
            else gradeValue = 1.0; // أو 0 لو تحب F = 0
          }
        } else {
          // لا درجة من 100 ولا حفظ → نخليها F كبداية (الطالب يغيّرها)
          gradeValue = 1.0;
        }
      }

      return {
        id: c.id,
        name,
        hours,
        grade: gradeValue
      };
    });

    return {
      currentGPA,
      earnedHours,
      planHours,
      courses: mappedCourses
    };
  }

  // --------------------------------------------------
  // التهيئة الأولى للـ UI
  // --------------------------------------------------
  init() {
    // تعبئة الحقول من state (القيم القادمة من البروفايل)
    if (this.dom.inputs.gpa) {
      this.dom.inputs.gpa.value =
        this.state.currentGPA ? this.state.currentGPA.toFixed(2) : '';
    }
    if (this.dom.inputs.earned) {
      this.dom.inputs.earned.value = this.state.earnedHours || '';
    }
    if (this.dom.inputs.plan) {
      this.dom.inputs.plan.value = this.state.planHours || 130;
    }

    // بناء صفوف المواد
    if (this.state.courses.length > 0) {
      this.state.courses.forEach((c) => this.renderRow(c));
    } else {
      // لو ما فيه مواد في البروفايل نبدأ بصف واحد فاضي
      this.renderRow();
    }

    // أول حساب
    this.calculate();

    // ربط الأحداث
    this.bindEvents();
  }

  bindEvents() {
    // إضافة مادة جديدة
    this.dom.addBtn?.addEventListener('click', () => {
      this.renderRow();
      this.calculate();
    });

    // إعادة التعيين إلى بيانات البروفايل
    this.dom.resetBtn?.addEventListener('click', () => {
      if (!confirm('هل أنت متأكد؟ سيتم إعادة تحميل البيانات من البروفايل وحذف التعديلات في صفحة المعدل.')) {
        return;
      }

      let profile = null;
      if (window.UQUActions && typeof window.UQUActions.getProfile === 'function') {
        profile = window.UQUActions.getProfile();
      }
      if (!profile) {
        profile = Utils.Storage.get('uqu_profile_v2', null);
      }

      this.state = this.buildStateFromProfile(profile, null);
      Utils.Storage.set('gpa_data', this.state);

      // إعادة بناء الصفوف
      this.dom.container.innerHTML = '';
      if (this.state.courses.length > 0) {
        this.state.courses.forEach((c) => this.renderRow(c));
      } else {
        this.renderRow();
      }

      // إعادة تعبئة الحقول
      if (this.dom.inputs.gpa) {
        this.dom.inputs.gpa.value =
          this.state.currentGPA ? this.state.currentGPA.toFixed(2) : '';
      }
      if (this.dom.inputs.earned) {
        this.dom.inputs.earned.value = this.state.earnedHours || '';
      }
      if (this.dom.inputs.plan) {
        this.dom.inputs.plan.value = this.state.planHours || 130;
      }

      this.calculate();
    });

    // أي تغيير في الحقول الأساسية
    Object.values(this.dom.inputs).forEach((input) => {
      input?.addEventListener('input', () => this.updateState());
    });
  }

  // --------------------------------------------------
  // رسم صف مادة واحدة
  // --------------------------------------------------
  renderRow(data = { name: '', hours: 3, grade: 0 }) {
    const row = Utils.createElement('div', 'animate-block');

    row.style.cssText =
      'display:grid; grid-template-columns: 2fr 1fr 1fr auto; gap:10px; align-items:center; padding:10px; background:var(--surface); border:1px solid var(--border); border-radius:12px; box-shadow:var(--shadow-sm); margin-bottom:8px;';

    const grades = [
      { L: 'A+', V: 5 },
      { L: 'A', V: 4.75 },
      { L: 'B+', V: 4.5 },
      { L: 'B', V: 4.0 },
      { L: 'C+', V: 3.5 },
      { L: 'C', V: 3.0 },
      { L: 'D+', V: 2.5 },
      { L: 'D', V: 2.0 },
      { L: 'F', V: 1.0 }
    ];

    row.innerHTML = `
      <input type="text" class="c-name" placeholder="اسم المادة" value="${data.name || ''}"
        style="width:100%; padding:8px; border:1px solid var(--border); border-radius:8px; background:var(--bg); color:var(--fg);">
      
      <input type="number" class="c-hours" min="1" max="12" value="${data.hours || 3}"
        style="width:100%; padding:8px; border:1px solid var(--border); border-radius:8px; background:var(--bg); color:var(--fg); text-align:center;" title="الساعات">
      
      <select class="c-grade"
        style="width:100%; padding:8px; border:1px solid var(--border); border-radius:8px; background:var(--bg); color:var(--fg); cursor:pointer;">
        ${grades
          .map(
            (g) =>
              `<option value="${g.V}" ${
                Number(data.grade) === g.V ? 'selected' : ''
              }>${g.L}</option>`
          )
          .join('')}
      </select>
      
      <button class="c-del"
        style="background:transparent; border:none; color:var(--danger); font-size:1.2rem; cursor:pointer; padding:0 8px;">&times;</button>
    `;

    const inputs = row.querySelectorAll('input, select');
    inputs.forEach((inp) =>
      inp.addEventListener('input', () => this.updateState())
    );

    row.querySelector('.c-del').addEventListener('click', () => {
      row.remove();
      this.updateState();
    });

    this.dom.container.appendChild(row);

    // أنيميشن بسيطة للظهور
    requestAnimationFrame(() => {
      row.style.opacity = '0';
      row.style.transform = 'translateY(10px)';
      row.style.transition = '0.3s';
      requestAnimationFrame(() => {
        row.style.opacity = '1';
        row.style.transform = 'translateY(0)';
      });
    });
  }

  // --------------------------------------------------
  // تحديث state من الـ DOM
  // --------------------------------------------------
  updateState() {
    this.state.currentGPA =
      parseFloat(this.dom.inputs.gpa?.value) || 0;
    this.state.earnedHours =
      parseFloat(this.dom.inputs.earned?.value) || 0;
    this.state.planHours =
      parseFloat(this.dom.inputs.plan?.value) || 130;

    const rows = Array.from(this.dom.container.children);
    this.state.courses = rows.map((r) => ({
      name: r.querySelector('.c-name').value,
      hours: parseFloat(r.querySelector('.c-hours').value) || 0,
      grade: parseFloat(r.querySelector('.c-grade').value) || 0
    }));

    // حفظ تجارب الطالب (الدرجات اللي يتوقعها)
    Utils.Storage.set('gpa_data', this.state);

    this.calculate();
  }

  // --------------------------------------------------
  // الحساب الفعلي للمعدل
  // --------------------------------------------------
  calculate() {
    // نقاط المعدل القديم
    const oldPoints =
      (this.state.currentGPA || 0) * (this.state.earnedHours || 0);

    let termPoints = 0;
    let termHours  = 0;

    this.state.courses.forEach((c) => {
      termPoints += (c.grade || 0) * (c.hours || 0);
      termHours  += (c.hours || 0);
    });

    const totalHours  = (this.state.earnedHours || 0) + termHours;
    const totalPoints = oldPoints + termPoints;

    const termGPA =
      termHours > 0 ? termPoints / termHours : 0;

    const newGPA =
      totalHours > 0
        ? totalPoints / totalHours
        : this.state.currentGPA || 0;

    const remaining = (this.state.planHours || 130) - totalHours;

    if (this.dom.outputs.newGpa)
      this.dom.outputs.newGpa.textContent =
        newGPA.toFixed(2);

    if (this.dom.outputs.termGpa)
      this.dom.outputs.termGpa.textContent =
        termGPA.toFixed(2);

    if (this.dom.outputs.termHours)
      this.dom.outputs.termHours.textContent = termHours;

    if (this.dom.outputs.totalEarned)
      this.dom.outputs.totalEarned.textContent = totalHours;

    if (this.dom.outputs.remaining) {
      this.dom.outputs.remaining.textContent =
        remaining > 0 ? remaining : '0';
      this.dom.outputs.remaining.style.color =
        remaining <= 0
          ? 'var(--success)'
          : 'var(--danger)';
    }
  }
}


// =================================================================
// 6. PLAN PAGE — ADVANCED PLANNER (from plan.html)
// =================================================================

function initPlanPage() {
  // نشتغل فقط لو عناصر البلان موجودة
  if (!document.getElementById('planGrid')) return;

  (function () {
    // --- Utilities ---
    const $ = (id) => document.getElementById(id);
    const storage = {
      get(k, def) {
        try {
          return JSON.parse(localStorage.getItem(k)) ?? def;
        } catch {
          return def;
        }
      },
      set(k, v) {
        try {
          localStorage.setItem(k, JSON.stringify(v));
        } catch {}
      },
      del(k) {
        localStorage.removeItem(k);
      }
    };

    const dayIndex = {
      'الأحد': 0,
      'الإثنين': 1,
      'الثلاثاء': 2,
      'الأربعاء': 3,
      'الخميس': 4,
      'الجمعة': 5,
      'السبت': 6
    };

    function pad2(n) {
      return n.toString().padStart(2, '0');
    }

    function parseTimeToMinutes(t) {
      const [h, m] = t.split(':').map(Number);
      return h * 60 + m;
    }

    function minutesToTime(mins) {
      mins = Math.max(0, mins);
      const h = Math.floor(mins / 60) % 24;
      const m = mins % 60;
      return pad2(h) + ':' + pad2(m);
    }

    function getNextSundayDate() {
      const d = new Date();
      const diff = (7 - d.getDay()) % 7;
      if (diff === 0) d.setDate(d.getDate() + 7);
      else d.setDate(d.getDate() + diff);
      d.setHours(0, 0, 0, 0);
      return d;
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

    function calculateProgressPerSession(difficulty, speed) {
      let base = 5;
      if (difficulty === 'easy') base = 8;
      if (difficulty === 'hard') base = 3;

      if (speed === 'fast') base *= 1.2;
      if (speed === 'slow') base *= 0.8;

      return Math.round(base * 10) / 10;
    }

    function uuid() {
      return 'c-' + Math.random().toString(16).slice(2) + Date.now().toString(16);
    }

    const profile = storage.get('uqu_profile_v2', null);

    const defaultSlots = [
      { day: 'الأحد', from: '18:00', to: '20:00', place: 'البيت' },
      { day: 'الإثنين', from: '16:00', to: '18:00', place: 'المكتبة' },
      { day: 'الأربعاء', from: '19:00', to: '21:00', place: '' }
    ];

    // ✅ البروفايل هو المصدر الأساسي للـ courses + slots
    function buildInitialStateFromProfile(profile) {
      if (!profile) {
        return {
          planTitle: 'خطة دراسة الفصل',
          sessionMin: 60,
          weeks: 6,
          planStart: null,
          courses: [],
          slots: defaultSlots,
          plan: [],
          tasks: [],            // مهام يدوية
          filterCourseId: 'all',
          currentWeekView: 1
        };
      }

      const basic = profile.basic || {};
      const learning = profile.learning || {};
      const coursesFromProfile = profile.courses || [];

      const title =
        basic.name && basic.major
          ? `خطة ${basic.name} - ${basic.major}`
          : 'خطة دراسة الفصل';

      const semStart = basic.semStart || new Date().toISOString().split('T')[0];
      const weeks = basic.weeks || 16;

      const sessionMin = learning.focusMinutes || 60;
      const speed = learning.speed || 'normal';

      const courses = coursesFromProfile.map((c) => ({
        id: c.id,
        name: c.name,
        color: '#6366f1',
        examDate: c.examDate,
        difficulty: c.difficulty,
        currentProgress: c.currentProgress || 0,
        progressPerSession: calculateProgressPerSession(c.difficulty, speed),
        weeklyHours: 0
      }));

      const slotsFromProfile =
        learning.slots && Array.isArray(learning.slots) && learning.slots.length
          ? learning.slots
          : defaultSlots;

      return {
        planTitle: title,
        sessionMin,
        weeks,
        planStart: semStart,
        courses,
        slots: slotsFromProfile,
        plan: [],
        tasks: [],
        filterCourseId: 'all',
        currentWeekView: 1
      };
    }

    let state = storage.get('uqu_plan_v5', null);
    const hasProfile = !!profile;

    if (!state) {
      state = buildInitialStateFromProfile(profile);
    } else if (hasProfile) {
      const baseFromProfile = buildInitialStateFromProfile(profile);
      state.planTitle = baseFromProfile.planTitle;
      state.sessionMin = baseFromProfile.sessionMin;
      state.planStart = baseFromProfile.planStart;
      state.courses = baseFromProfile.courses;
      state.slots = baseFromProfile.slots;
      if (!state.tasks) state.tasks = [];
    }

    if (!state.tasks) state.tasks = [];

    storage.set('uqu_plan_v5', state);

    if (!profile) {
      const grid = $('planGrid');
      if (grid && (!state.plan || !state.plan.length)) {
        grid.innerHTML = `
          <div class="empty-placeholder">
            <div style="font-size:4rem; margin-bottom:20px;">⚠️</div>
            <h3>لم يتم إعداد البروفايل الذكي</h3>
            <p>يمكنك الذهاب إلى صفحة <strong>البروفايل</strong> وملء البيانات لاقتراح خطة آلية، أو الاستمرار هنا يدويًا.</p>
          </div>
        `;
      }
    }

    function getPlanStartDateObj() {
      if (state.planStart) {
        const d = new Date(state.planStart + 'T00:00:00');
        d.setHours(0, 0, 0, 0);
        return d;
      }
      const d = getNextSundayDate();
      return d;
    }
const els = {
  planTitle: $('planTitle'),
  daySel: $('daySel'),
  fromTime: $('fromTime'),
  place: $('placeInput'),
  addBtn: $('addSlotBtn'),
  chips: $('chipsBox'),
  planGrid: $('planGrid'),
  hours: $('statHours'),
  sessions: $('statSessions'),
  start: $('statStart'),
  courseName: $('courseName'),
  courseColor: $('courseColor'),
  courseCurrent: $('courseCurrent'),
  coursePerSession: $('coursePerSession'),
  courseWeekly: $('courseWeekly'),
  courseExam: $('courseExam'),
  addCourseBtn: $('addCourseBtn'),
  coursesList: $('coursesList'),
  courseFilter: $('courseFilter'),
  weekPrev: $('weekPrev'),
  weekNext: $('weekNext'),
  weekLabel: $('weekLabel'),

  // عناصر المهام اليدوية
  taskTitle: $('taskTitle'),
  taskDay: $('taskDay'),
  taskTime: $('taskTime'),
  taskDuration: $('taskDuration'),
  taskType: $('taskType'),
  taskCourse: $('taskCourse'),
  addTaskBtn: $('addTaskBtn'),
  tasksMiniList: $('tasksMiniList'),

  taskDeadlineDate: $('taskDeadlineDate'),   // التاريخ
  taskDeadlineTime: $('taskDeadlineTime'),   // الوقت الجديد
  deadlineWeekday: $('deadlineWeekday')      // عرض يوم الأسبوع تلقائياً
};

// تغيير اليوم تلقائياً عندما يغيّر المستخدم تاريخ الـ Deadline
if (els.taskDeadlineDate && els.taskDay) {
  els.taskDeadlineDate.addEventListener('change', () => {
    const val = els.taskDeadlineDate.value;
    if (!val) return;

    const d = new Date(val + 'T00:00:00');
    d.setHours(0, 0, 0, 0);

    const dow = d.getDay(); // 0 الأحد .. 6 السبت
    const dayNameFromDate = Object.keys(dayIndex).find(
      (k) => dayIndex[k] === dow
    );
    if (dayNameFromDate) {
      els.taskDay.value = dayNameFromDate;
    }
  });
}

    // دالة مساعدة لأسماء الأيام
    const weekdayNames = [
      'الأحد',
      'الإثنين',
      'الثلاثاء',
      'الأربعاء',
      'الخميس',
      'الجمعة',
      'السبت'
    ];

    // عندما يختار المستخدم تاريخ للـ Deadline:
    // نكتب اليوم تلقائياً في الـ span، ولو اليوم في القائمة فاضي نضبطه
    if (els.taskDeadlineDate && els.deadlineWeekday) {
      els.taskDeadlineDate.addEventListener('change', () => {
        if (!els.taskDeadlineDate.value) {
          els.deadlineWeekday.textContent = '—';
          return;
        }

        const d = new Date(els.taskDeadlineDate.value + 'T00:00:00');
        const dayName = weekdayNames[d.getDay()] || '—';
        els.deadlineWeekday.textContent = dayName;

        // لو المستخدم ما اختار اليوم في القائمة، نخليه نفس اليوم المحسوب
        if (els.taskDay && !els.taskDay.value) {
          els.taskDay.value = dayName;
        }
      });
    }

// العكس: لو اختار اليوم من القائمة وما حدد تاريخ،
// نحدد له أقرب يوم قادم من "تاريخ اليوم الحقيقي"
if (els.taskDay && els.taskDeadlineDate) {
  els.taskDay.addEventListener('change', () => {
    const selectedDay = els.taskDay.value;
    if (!selectedDay) return;

    // نحسب أقرب يوم قادم من اليوم الحالي
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const todayDow = today.getDay();                // 0..6 (0 = الأحد)
    const targetDow = dayIndex[selectedDay];        // 0..6 بحسب قاموسنا

    let diff = (targetDow - todayDow + 7) % 7;      // عدد الأيام حتى اليوم المطلوب
    const d = new Date(today);
    d.setDate(today.getDate() + diff);

    const iso = formatISODate(d);
    els.taskDeadlineDate.value = iso;               // نحدّث حقل التاريخ

    // تحديث الـ span الذي يعرض اسم اليوم لو موجود
    if (els.deadlineWeekday) {
      const dayName = weekdayNames[d.getDay()] || '—';
      els.deadlineWeekday.textContent = dayName;
    }
  });
}



    if (els.planTitle) {
      els.planTitle.value = state.planTitle || 'خطة دراسة الفصل';
    }

    const hasProfileData = !!profile;

    if (hasProfileData) {
      if (els.addCourseBtn) els.addCourseBtn.disabled = true;
      ['courseName', 'courseColor', 'courseCurrent', 'coursePerSession', 'courseWeekly', 'courseExam']
        .forEach((key) => {
          if (els[key]) {
            els[key].disabled = true;
            els[key].style.opacity = '0.7';
            els[key].style.cursor = 'not-allowed';
          }
        });

      if (els.coursesList) {
        const group = els.coursesList.closest('.input-group');
        if (group) {
          const hint = document.createElement('p');
          hint.style.cssText = 'font-size:0.78rem; color:var(--muted); margin-top:6px;';
          hint.textContent = 'المواد تأتي تلقائيًا من صفحة البروفايل. لتعديلها، استخدم صفحة البروفايل.';
          group.appendChild(hint);
        }
      }

      if (els.chips) {
        const groupSlots = els.chips.closest('.input-group');
        if (groupSlots) {
          const hint2 = document.createElement('p');
          hint2.style.cssText = 'font-size:0.78rem; color:var(--muted); margin-top:6px;';
          hint2.textContent = 'أوقات المذاكرة تأتي تلقائيًا من صفحة البروفايل. لتعديلها، استخدم صفحة البروفايل.';
          groupSlots.appendChild(hint2);
        }
      }
    }

    function save() {
      if (els.planTitle) {
        state.planTitle = els.planTitle.value.trim() || state.planTitle;
      }
      storage.set('uqu_plan_v5', state);
      updateStats();
    }

    function renderCourses() {
      if (!els.coursesList) return;
      els.coursesList.innerHTML = '';
      if (!state.courses.length) {
        els.coursesList.innerHTML =
          '<span style="font-size:0.8rem; color:var(--muted);">لا توجد مواد بعد. انتقل إلى صفحة <strong>البروفايل</strong> لإضافة موادك ثم عد إلى هذه الصفحة لتوليد الخطة.</span>';
      } else {
        state.courses.forEach((c) => {
          const row = document.createElement('div');
          row.className = 'course-row';
          const examText = c.examDate ? `اختبار: ${c.examDate}` : 'اختبار غير محدد';
          row.innerHTML = `
            <div class="course-main">
              <span class="task-course-dot" style="background:${c.color};"></span>
              <div>
                <div class="course-name">${c.name}</div>
                <div class="course-sub">
                  منجز: ${c.currentProgress || 0}% • ${c.progressPerSession || 0}% لكل جلسة
                </div>
                <div class="course-sub">
                  ${examText}
                </div>
              </div>
            </div>
            <button class="course-delete" title="حذف المادة">✕</button>
          `;

          const delBtn = row.querySelector('.course-delete');

          if (hasProfileData) {
            delBtn.disabled = true;
            delBtn.style.opacity = '0.4';
            delBtn.style.cursor = 'not-allowed';
            delBtn.title = 'تعديل المواد يتم من صفحة البروفايل';
          } else {
            delBtn.onclick = () => {
              if (!confirm('حذف هذه المادة من الخطة؟ سيتم حذف جلساتها عند إعادة التوليد.')) return;
              state.courses = state.courses.filter((x) => x.id !== c.id);
              save();
              renderCourses();
              renderCourseFilter();
            };
          }

          els.coursesList.appendChild(row);
        });
      }
      renderCourseFilter();
      syncTaskCourseOptions();
    }

    function renderCourseFilter() {
      if (!els.courseFilter) return;
      const current = state.filterCourseId || 'all';
      els.courseFilter.innerHTML = '<option value="all">كل المواد</option>';
      state.courses.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.name;
        els.courseFilter.appendChild(opt);
      });
      els.courseFilter.value =
        current === 'all'
          ? 'all'
          : state.courses.find((c) => c.id === current)?.id || 'all';
      state.filterCourseId = els.courseFilter.value;
      storage.set('uqu_plan_v5', state);
    }

    // مزامنة المواد مع حقل اختيار المادة في المهام
    function syncTaskCourseOptions() {
      if (!els.taskCourse) return;
      els.taskCourse.innerHTML =
        '<option value="">غير مرتبط بمادة معيّنة</option>';
      state.courses.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.name;
        els.taskCourse.appendChild(opt);
      });
    }

    function renderChips() {
      if (!els.chips) return;
      els.chips.innerHTML = '';
      if (!state.slots.length) {
        els.chips.innerHTML =
          '<span style="font-size:0.8rem; color:var(--muted);">لا توجد فترات مضافة بعد.</span>';
        return;
      }
      state.slots.forEach((s, i) => {
        const chip = document.createElement('div');
        chip.className = 'slot-chip';
        chip.innerHTML = `<b>${s.day}</b> ${s.from} - ${s.to || ''} <span style="font-size:10px">❌</span>`;
        if (!hasProfileData) {
          chip.onclick = () => {
            if (!confirm('حذف هذه الفترة؟')) return;
            state.slots.splice(i, 1);
            save();
            renderChips();
          };
        } else {
          chip.style.cursor = 'not-allowed';
        }
        els.chips.appendChild(chip);
      });
    }

    function calcTotalPlanMinutes() {
      if (!state.plan || !state.plan.length) return 0;
      return state.plan.reduce((acc, t) => {
        const start = parseTimeToMinutes(t.time);
        const end = parseTimeToMinutes(t.timeEnd);
        return acc + Math.max(0, end - start);
      }, 0);
    }

    function updateStats() {
      if (els.start) {
        if (state.planStart) {
          const d = new Date(state.planStart + 'T00:00:00');
          els.start.innerText = d.toLocaleDateString('ar-SA', {
            month: 'short',
            day: 'numeric'
          });
        } else {
          const startSunday = getNextSundayDate();
          els.start.innerText = startSunday.toLocaleDateString('ar-SA', {
            month: 'short',
            day: 'numeric'
          });
        }
      }

      const totalMins = calcTotalPlanMinutes();
      const totalHours = totalMins / 60;
      const totalSessions = state.plan ? state.plan.length : 0;

      if (els.hours) els.hours.innerText = totalHours.toFixed(1);
      if (els.sessions) els.sessions.innerText = totalSessions.toString();
    }

    function buildWeeklySessions() {
      const sessions = [];
      state.slots.forEach((slot) => {
        const fromMins = parseTimeToMinutes(slot.from);
        const toMins = slot.to ? parseTimeToMinutes(slot.to) : fromMins + (state.sessionMin || 60);
        let duration = toMins - fromMins;
        if (duration <= 0) duration = state.sessionMin || 60;

        const step = state.sessionMin || 60;
        const count = Math.max(1, Math.floor(duration / step) || 1);
        for (let s = 0; s < count; s++) {
          const startM = fromMins + s * step;
          const endM = startM + step;
          sessions.push({
            day: slot.day,
            startMins: startM,
            endMins: endM,
            place: slot.place || 'غير محدد'
          });
        }
      });
      sessions.sort((a, b) => {
        const di = (dayIndex[a.day] ?? 0) - (dayIndex[b.day] ?? 0);
        if (di !== 0) return di;
        return a.startMins - b.startMins;
      });
      return sessions;
    }

    function computeCurrentWeekFromToday() {
      if (!state.planStart) return 1;
      const base = new Date(state.planStart + 'T00:00:00');
      base.setHours(0, 0, 0, 0);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffDays = Math.floor((today - base) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) return 1;
      let idx = Math.floor(diffDays / 7) + 1;
      if (idx > state.weeks) idx = state.weeks;
      if (idx < 1) idx = 1;
      return idx;
    }

    function renderWeekNav() {
      if (!els.weekLabel) return;
      const w = state.currentWeekView || 1;
      const weeksTotal = state.weeks || 1;
      if (state.planStart) {
        const start = new Date(state.planStart + 'T00:00:00');
        start.setDate(start.getDate() + (w - 1) * 7);
        const end = new Date(start);
        end.setDate(start.getDate() + 6);
        const sTxt = start.toLocaleDateString('ar-SA', {
          month: 'short',
          day: 'numeric'
        });
        const eTxt = end.toLocaleDateString('ar-SA', {
          month: 'short',
          day: 'numeric'
        });
        els.weekLabel.textContent = `الأسبوع ${w} • ${sTxt} - ${eTxt}`;
      } else {
        els.weekLabel.textContent = `الأسبوع ${w}`;
      }
      if (els.weekPrev) els.weekPrev.disabled = w <= 1;
      if (els.weekNext) els.weekNext.disabled = w >= weeksTotal;
    }

    function computeNowSessions() {
      if (!state.plan || !state.plan.length)
        return { currentId: null, nextId: null, nextDiffText: '' };
      const now = new Date();
      const nowTs = now.getTime();
      let current = null;
      let next = null;
      let nextStartTs = null;

      state.plan.forEach((t) => {
        if (!t.date || !t.time) return;
        const start = new Date(t.date + 'T' + t.time + ':00');
        const end = new Date(t.date + 'T' + (t.timeEnd || t.time) + ':00');
        const sTs = start.getTime();
        const eTs = end.getTime();

        if (nowTs >= sTs && nowTs <= eTs) {
          if (
            !current ||
            sTs <
              new Date(current.date + 'T' + current.time + ':00').getTime()
          ) {
            current = t;
          }
        } else if (sTs > nowTs) {
          if (nextStartTs === null || sTs < nextStartTs) {
            next = t;
            nextStartTs = sTs;
          }
        }
      });

      let diffText = '';
      if (next && nextStartTs) {
        const diffMs = nextStartTs - nowTs;
        const dayMs = 1000 * 60 * 60 * 24;
        const diffDays = Math.floor(diffMs / dayMs);
        if (diffDays > 0) {
          diffText = `بعد ${diffDays} يوم`;
        } else {
          const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
          if (diffHours > 0) {
            diffText = `بعد ${diffHours} ساعة`;
          } else {
            const diffMinutes = Math.max(
              1,
              Math.floor(diffMs / (1000 * 60))
            );
            diffText = `بعد ${diffMinutes} دقيقة`;
          }
        }
      }

      return {
        currentId: current ? current.id : null,
        nextId: next ? next.id : null,
        nextDiffText: diffText
      };
    }

    function getDateForWeekAndDay(weekIndexZero, dayName) {
      const base = getPlanStartDateObj();
      const offsetDays = weekIndexZero * 7 + (dayIndex[dayName] ?? 0);
      const d = new Date(base);
      d.setDate(base.getDate() + offsetDays);
      return formatISODate(d);
    }

    function generatePlan() {
      if (!state.slots.length) return alert('أضف أوقات متاحة أولاً!');
      if (!state.courses.length)
        return alert('أضف مادة واحدة على الأقل أو استخدم صفحة البروفايل!');
      if (!state.sessionMin || state.sessionMin < 20)
        return alert('مدة الجلسة قصيرة جداً.');

      const weeklySessionsTemplate = buildWeeklySessions();
      if (!weeklySessionsTemplate.length) {
        return alert('الفترات المتاحة قصيرة جداً بالنسبة لمدة الجلسة.');
      }

      const startDate = getPlanStartDateObj();
      state.planStart = formatISODate(startDate);

      const courses = state.courses;
      const demand = {};
      const deadlineWeek = {};
      const warnings = [];
      const maxWeeks = state.weeks || 1;
      const weeklyCap = weeklySessionsTemplate.length;
      const dayMs = 1000 * 60 * 60 * 24;

      courses.forEach((c) => {
        const current = Math.min(
          100,
          Math.max(0, parseFloat(c.currentProgress) || 0)
        );
        const perSession = Math.max(
          0,
          parseFloat(c.progressPerSession) || 0
        );
        let remaining = Math.max(0, 100 - current);
        let requiredSessions;

        if (perSession > 0) {
          requiredSessions = Math.ceil(remaining / perSession);
        } else {
          const wh = Math.max(1, parseInt(c.weeklyHours) || 1);
          requiredSessions = wh * maxWeeks;
        }

        demand[c.id] = requiredSessions;

        if (c.examDate) {
          const base = getPlanStartDateObj();
          const exam = new Date(c.examDate + 'T00:00:00');
          let diff = Math.floor((exam - base) / dayMs);
          let wIdx = diff < 0 ? 1 : Math.floor(diff / 7) + 1;
          if (wIdx > maxWeeks) wIdx = maxWeeks;
          if (wIdx < 1) wIdx = 1;
          deadlineWeek[c.id] = wIdx;
        } else {
          deadlineWeek[c.id] = maxWeeks;
        }

        const weeksWindow = deadlineWeek[c.id];
        const capacity = weeklyCap * weeksWindow;
        if (requiredSessions > capacity) {
          warnings.push(
            `المادة "${c.name}" تحتاج تقريبًا ${requiredSessions} جلسة حتى تصل 100٪، لكن السعة المتاحة حتى الاختبار هي ${capacity} جلسة فقط.`
          );
        }
      });

      const studyTasks = [];

      for (let w = 1; w <= maxWeeks; w++) {
        const weeklyQuota = {};
        const weeklyAssigned = {};
        Object.keys(demand).forEach((cid) => {
          const left = demand[cid];
          if (left <= 0 || w > deadlineWeek[cid]) {
            weeklyQuota[cid] = 0;
            weeklyAssigned[cid] = 0;
            return;
          }
          const weeksRemaining = deadlineWeek[cid] - w + 1;
          weeklyQuota[cid] = Math.min(left, Math.ceil(left / weeksRemaining));
          weeklyAssigned[cid] = 0;
        });

        weeklySessionsTemplate.forEach((sess) => {
          let chosenId = null;
          let bestScore = -Infinity;

          Object.keys(demand).forEach((cid) => {
            const left = demand[cid];
            if (left <= 0 || w > deadlineWeek[cid]) return;
            const quotaLeft = weeklyQuota[cid] - weeklyAssigned[cid];
            if (quotaLeft > 0) {
              const score = quotaLeft * 1000 + left;
              if (score > bestScore) {
                bestScore = score;
                chosenId = cid;
              }
            }
          });

          if (!chosenId) {
            Object.keys(demand).forEach((cid) => {
              const left = demand[cid];
              if (left <= 0 || w > deadlineWeek[cid]) return;
              if (left > bestScore) {
                bestScore = left;
                chosenId = cid;
              }
            });
          }

          if (!chosenId) return;

          const course = courses.find((c) => c.id === chosenId);
          if (!course) return;

          demand[chosenId]--;
          if (weeklyQuota[chosenId] > 0) weeklyAssigned[chosenId]++;

          const dateISO = getDateForWeekAndDay(w - 1, sess.day);

          studyTasks.push({
            id: uuid(),
            kind: 'study',
            week: w,
            day: sess.day,
            date: dateISO,
            time: minutesToTime(sess.startMins),
            timeEnd: minutesToTime(sess.endMins),
            courseId: course.id,
            courseName: course.name,
            courseColor: course.color,
            title: `${course.name}: جلسة تقدّم دراسي`,
            place: sess.place,
            note: `هذه الجلسة يفترض أن تضيف تقريبًا ${
              course.progressPerSession || '?'
            }% من التقدم في المادة`
          });
        });
      }

      const manualTasks = state.tasks || [];
      state.plan = studyTasks.concat(manualTasks);

      const weeksWithTasks = Array.from(new Set(state.plan.map((t) => t.week))).sort(
        (a, b) => a - b
      );
      state.currentWeekView = weeksWithTasks[0] || 1;

      storage.set('uqu_plan_v5', state);
      renderWeekNav();
      renderPlan();
      if (warnings.length) {
        alert(
          'تنبيه في توزيع الخطة:\n' + warnings.join('\n')
        );
      }
    }

    function renderPlan() {
      if (!els.planGrid) return;
      els.planGrid.innerHTML = '';
      if (!state.plan.length) {
        els.planGrid.innerHTML = `
          <div class="empty-placeholder">
            <div style="font-size:4rem; margin-bottom:20px;">📅</div>
            <h3>الجدول جاهز للتوليد</h3>
            <p>تأكد أن موادك مُعرّفة في صفحة البروفايل، ثم أضف فتراتك المتاحة واضغط "توليد الجدول الذكي".</p>
          </div>`;
        updateStats();
        return;
      }

      const days = [
        'الأحد',
        'الإثنين',
        'الثلاثاء',
        'الأربعاء',
        'الخميس',
        'الجمعة',
        'السبت'
      ];
      const maxWeeks = state.weeks || 1;
      let weekToShow = state.currentWeekView || 1;
      const filterId = state.filterCourseId || 'all';

      const nowInfo = computeNowSessions();

      const weeksWithTasks = Array.from(new Set(state.plan.map((t) => t.week)));
      if (!weeksWithTasks.includes(weekToShow)) {
        weekToShow = weeksWithTasks.sort((a, b) => a - b)[0] || 1;
        state.currentWeekView = weekToShow;
        storage.set('uqu_plan_v5', state);
      }

      for (let w = 1; w <= maxWeeks; w++) {
        if (w !== weekToShow) continue;

        days.forEach((dayName) => {
          const dayTasks = state.plan
            .filter(
              (t) =>
                t.week === w &&
                t.day === dayName &&
                (filterId === 'all' || t.courseId === filterId)
            )
            .sort((a, b) => a.time.localeCompare(b.time));

          const col = document.createElement('div');
          col.className = 'day-column';
          col.dataset.day = dayName;
          col.dataset.week = String(w);

          const coursesSet = new Set(dayTasks.map((t) => t.courseName || t.type));
          const coursesText = dayTasks.length
            ? Array.from(coursesSet)
                .filter(Boolean)
                .join('، ')
            : 'لا توجد جلسات';

          col.innerHTML = `
            <div class="day-header">
              <div class="day-header-top">
                <span>${dayName}</span>
                <span class="week-pill">الأسبوع ${w}</span>
              </div>
              <div class="day-meta">
                <span>جلسات: ${dayTasks.length}</span>
                <span>مواد/مهام اليوم: ${coursesText}</span>
              </div>
            </div>
          `;

          col.ondragover = (e) => {
            e.preventDefault();
            col.classList.add('drag-over');
          };
          col.ondragleave = () => col.classList.remove('drag-over');
          col.ondrop = (e) => {
            e.preventDefault();
            col.classList.remove('drag-over');
            const dataStr = e.dataTransfer.getData('text/plain');
            if (!dataStr) return;
            const taskData = JSON.parse(dataStr);

            state.plan = state.plan.filter((t) => t.id !== taskData.id);

            const targetWeek = parseInt(col.dataset.week, 10) || 1;
            const targetDay = col.dataset.day;

            taskData.week = targetWeek;
            taskData.day = targetDay;
            taskData.date = getDateForWeekAndDay(targetWeek - 1, targetDay);

            state.plan.push(taskData);

            // لو كانت مهمة يدوية، حدّثها داخل state.tasks أيضاً
            if (taskData.kind === 'manual' && state.tasks) {
              const idx = state.tasks.findIndex((t) => t.id === taskData.id);
              if (idx !== -1) state.tasks[idx] = taskData;
            }

            storage.set('uqu_plan_v5', state);
            renderPlan();
            renderTasksMiniList();
          };

          dayTasks.forEach((task) => {
            const card = document.createElement('div');
            card.className = 'task-card';
            if (task.id === nowInfo.currentId) {
              card.classList.add('is-now');
            }
            card.draggable = true;
            const typeLabel = task.kind === 'manual'
              ? (task.type || 'مهمة')
              : (task.courseName || '');

            card.innerHTML = `
              <div class="task-course-line">
                <span class="task-course-dot" style="background:${task.courseColor || '#6366f1'};"></span>
                <span>${typeLabel}</span>
              </div>
              <div class="task-time">⏰ ${task.time} - ${task.timeEnd}</div>
              <div class="task-title">${task.title}</div>
              <div class="task-note">📍 ${task.place || 'غير محدد'} — 🗓 ${task.date}</div>
            `;

            if (task.id === nowInfo.currentId) {
              const badge = document.createElement('div');
              badge.className = 'task-now-badge';
              badge.textContent = '🔥 هذه الجلسة وقتها الآن';
              card.appendChild(badge);
            } else if (
              task.id === nowInfo.nextId &&
              nowInfo.nextDiffText
            ) {
              const badge = document.createElement('div');
              badge.className = 'task-next-badge';
              badge.textContent = `⏭ الجلسة القادمة (${nowInfo.nextDiffText})`;
              card.appendChild(badge);
            }

            card.ondragstart = (e) => {
              card.classList.add('ghost');
              e.dataTransfer.setData('text/plain', JSON.stringify(task));
            };
            card.ondragend = () => card.classList.remove('ghost');

            col.appendChild(card);
          });

          els.planGrid.appendChild(col);
        });
      }

      updateStats();
    }

    // قائمة مصغّرة للمهام اليدوية في الشريط الجانبي
    function renderTasksMiniList() {
      if (!els.tasksMiniList) return;
      const list = state.tasks || [];
      if (!list.length) {
        els.tasksMiniList.innerHTML =
          '<span style="font-size:0.8rem; color:var(--muted);">لا توجد مهام أو اختبارات مضافة بعد.</span>';
        return;
      }
      els.tasksMiniList.innerHTML = '';
      list
        .sort((a, b) => a.week - b.week || dayIndex[a.day] - dayIndex[b.day] || a.time.localeCompare(b.time))
        .forEach((t, idx) => {
          const div = document.createElement('div');
          div.className = 'tasks-mini-item';
          const typeLabel =
            t.type === 'exam'
              ? 'اختبار'
              : t.type === 'quiz'
              ? 'كويز'
              : t.type === 'assignment'
              ? 'واجب'
              : t.type === 'project'
              ? 'مشروع'
              : 'أخرى';

          div.innerHTML = `
            <div class="tasks-mini-main">
              <div class="tasks-mini-title">${t.title || '(بدون عنوان)'}</div>
              <div class="tasks-mini-meta">
                الأسبوع ${t.week} • ${t.day} • ${t.time} - ${t.timeEnd}
                ${t.courseName ? ' • ' + t.courseName : ''}
              </div>
            </div>
            <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
              <span class="tasks-mini-type">${typeLabel}</span>
              <button class="tasks-mini-remove" data-idx="${idx}">✕</button>
            </div>
          `;
          els.tasksMiniList.appendChild(div);
        });

      els.tasksMiniList
        .querySelectorAll('.tasks-mini-remove')
        .forEach((btn) => {
          btn.onclick = () => {
            const index = parseInt(btn.dataset.idx, 10);
            const removed = state.tasks.splice(index, 1)[0];
            if (removed) {
              state.plan = (state.plan || []).filter((p) => p.id !== removed.id);
              storage.set('uqu_plan_v5', state);
              renderTasksMiniList();
              renderPlan();
              updateStats();
            }
          };
        });
    }

    if (els.planTitle) els.planTitle.oninput = save;

    if (els.courseFilter) {
      els.courseFilter.onchange = () => {
        state.filterCourseId = els.courseFilter.value;
        storage.set('uqu_plan_v5', state);
        renderPlan();
      };
    }

    if (els.addBtn && !hasProfileData) {
      els.addBtn.onclick = () => {
        const from = els.fromTime?.value;
        if (!from) return;

        const sessionMins = state.sessionMin || 60;
        const fromMins = parseTimeToMinutes(from);
        const toMins = fromMins + sessionMins;
        const to = minutesToTime(toMins);

        state.slots.push({
          day: els.daySel?.value,
          from: from,
          to: to,
          place: els.place?.value.trim()
        });
        if (els.place) els.place.value = '';
        storage.set('uqu_plan_v5', state);
        renderChips();
        updateStats();
      };
    }

    // زر إضافة مهمة/اختبار يدوي
if (els.addTaskBtn) {
  els.addTaskBtn.onclick = () => {
    if (!state.planStart) {
      const base = getPlanStartDateObj();
      state.planStart = formatISODate(base);
    }

    const title = (els.taskTitle?.value || '').trim();
    let dayName = els.taskDay?.value || 'الأحد';
    const time = els.taskTime?.value || '19:00';
    const durationMin =
      parseInt(els.taskDuration?.value, 10) || 60;
    const type = els.taskType?.value || 'other';
    const courseId = els.taskCourse?.value || '';

    let deadlineDate = els.taskDeadlineDate?.value || '';
    const deadlineTime = els.taskDeadlineTime?.value || time;

    if (!title) return alert('أدخل عنوان المهمة أولاً.');

    // 🔒 منع اختيار موعد في الماضي (عند إدخال تاريخ يدوي)
    if (deadlineDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const d = new Date(deadlineDate + 'T00:00:00');
      d.setHours(0, 0, 0, 0);

      if (d < today) {
        alert('لا يمكن اختيار موعد في الماضي. اختر تاريخاً من اليوم فما بعد.');
        return;
      }
    }

    const startM = parseTimeToMinutes(time);
    const endM = startM + Math.max(15, durationMin);
    const timeEnd = minutesToTime(endM);

    let currentWeek = state.currentWeekView || 1;
    let dateISO;

    if (deadlineDate) {
      // ✅ عند وجود تاريخ، نستخدمه ونضبط اليوم عليه
      const base = getPlanStartDateObj();
      const d = new Date(deadlineDate + 'T00:00:00');
      d.setHours(0, 0, 0, 0);

      const diffDays = Math.floor((d - base) / (1000 * 60 * 60 * 24));
      if (diffDays >= 0) {
        currentWeek = Math.floor(diffDays / 7) + 1;
      } else {
        currentWeek = 1;
      }

      const dow = d.getDay(); // 0 الأحد، 1 الاثنين، ...
      const dayNameFromDate = Object.keys(dayIndex).find(
        (k) => dayIndex[k] === dow
      );
      if (dayNameFromDate) {
        dayName = dayNameFromDate;
        if (els.taskDay) els.taskDay.value = dayNameFromDate; // تحديث القائمة في الواجهة
      }

      dateISO = formatISODate(d);
    } else {
      // ✅ بدون إدخال تاريخ → نحسب أقرب يوم قادم من "اليوم الحقيقي"
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const todayDow = today.getDay();         // 0..6
      const targetDow = dayIndex[dayName];     // 0..6

      // أقرب يوم قادم (لو اخترت نفس اليوم، يعطي اليوم نفسه)
      let diff = (targetDow - todayDow + 7) % 7;
      const d = new Date(today);
      d.setDate(today.getDate() + diff);

      dateISO = formatISODate(d);
      deadlineDate = dateISO;                    // نعتبره Deadline أيضاً
      if (els.taskDeadlineDate) {
        els.taskDeadlineDate.value = dateISO;    // يعرض التاريخ في حقل التاريخ
      }

      const base = getPlanStartDateObj();
      const diffDays2 = Math.floor((d - base) / (1000 * 60 * 60 * 24));
      currentWeek = diffDays2 >= 0 ? Math.floor(diffDays2 / 7) + 1 : 1;
    }

    let courseName = '';
    let courseColor = '#0f172a';
    if (courseId) {
      const c = state.courses.find((x) => x.id === courseId);
      if (c) {
        courseName = c.name;
        courseColor = c.color || '#6366f1';
      }
    }

    const id = uuid();

    const taskObj = {
      id,
      kind: 'manual',
      week: currentWeek,
      day: dayName,
      date: dateISO,
      time,
      timeEnd,
      type,
      courseId: courseId || null,
      courseName: courseName || '',
      courseColor,
      title,
      place: '—',
      note: 'مهمة/اختبار تمت إضافتها يدويًا',
      deadlineDate: deadlineDate || null,
      deadlineTime: deadlineTime || null
    };

    state.tasks.push(taskObj);
    state.plan = (state.plan || []).concat([taskObj]);

    storage.set('uqu_plan_v5', state);
    renderTasksMiniList();
    renderPlan();
    updateStats();

    if (els.taskTitle) els.taskTitle.value = '';
  };
}

    const genBtnEl = $('genBtn');
    if (genBtnEl) genBtnEl.onclick = generatePlan;

    const resetBtn = $('resetBtn');
    if (resetBtn) {
      resetBtn.onclick = () => {
        if (
          confirm(
            'هل أنت متأكد؟ سيتم حذف الخطة والمواد والفترات والمهام المحفوظة.'
          )
        ) {
          storage.del('uqu_plan_v5');
          location.reload();
        }
      };
    }

    const copyBtn = $('copyBtn');
    if (copyBtn) {
      copyBtn.onclick = () => {
        if (!state.plan.length) return;
        let txt = `خطة دراسة: ${state.planTitle}\n`;
        txt += `عدد المواد: ${state.courses.length}\n`;
        txt += `الأسابيع: ${state.weeks}\nمدة الجلسة: ${state.sessionMin} دقيقة\n\n`;

        const sorted = [...state.plan].sort(
          (a, b) =>
            a.week - b.week ||
            dayIndex[a.day] - dayIndex[b.day] ||
            a.time.localeCompare(b.time)
        );

        sorted.forEach((t) => {
          txt += `الأسبوع ${t.week} - ${t.day} (${t.date}) ${t.time} - ${
            t.timeEnd
          }: [${t.courseName || t.type || ''}] ${t.title} @ ${t.place}\n`;
        });
        navigator.clipboard
          .writeText(txt)
          .then(() => alert('تم نسخ الخطة نصيًا!'));
      };
    }

    const icsBtn = $('icsBtn');
    if (icsBtn) {
      icsBtn.onclick = () => {
        if (!state.plan.length) return alert('لا توجد خطة!');
        let icsMsg =
          'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//UQU Academic Planner//AR\r\n';
        const now = new Date();
        const dtStamp =
          now.getFullYear().toString() +
          pad2(now.getMonth() + 1) +
          pad2(now.getDate()) +
          'T' +
          pad2(now.getHours()) +
          pad2(now.getMinutes()) +
          pad2(now.getSeconds());

        state.plan.forEach((t, idx) => {
          const dateStr = (t.date || '').replace(/-/g, '');
          const startTime = (t.time || '18:00').replace(':', '') + '00';
          const endTime =
            (t.timeEnd || t.time || '19:00').replace(':', '') + '00';
          const uid = `uqu-plan-${dateStr}-${idx}@uqu-planner`;

          icsMsg += 'BEGIN:VEVENT\r\n';
          icsMsg += 'UID:' + uid + '\r\n';
          icsMsg += 'DTSTAMP:' + dtStamp + '\r\n';
          icsMsg += 'SUMMARY:' + (t.title || t.courseName || '') + '\r\n';
          icsMsg += 'DESCRIPTION:' + (t.note || '') + '\r\n';
          icsMsg += 'LOCATION:' + (t.place || '') + '\r\n';
          icsMsg += 'DTSTART:' + dateStr + 'T' + startTime + '\r\n';
          icsMsg += 'DTEND:' + dateStr + 'T' + endTime + '\r\n';
          icsMsg += 'END:VEVENT\r\n';
        });
        icsMsg += 'END:VCALENDAR';

        const blob = new Blob([icsMsg], { type: 'text/calendar' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'study-plan.ics';
        a.click();
        URL.revokeObjectURL(url);
      };
    }

    // 👇 تعديل: لا نغيّر الأسبوع الحالي إذا كان محفوظاً من قبل
    if (!state.currentWeekView) {
      if (state.plan && state.plan.length && state.planStart) {
        const fromToday = computeCurrentWeekFromToday();
        const weeksWithTasks = Array.from(
          new Set(state.plan.map((t) => t.week))
        );

        if (weeksWithTasks.includes(fromToday)) {
          state.currentWeekView = fromToday;
        } else if (weeksWithTasks.length) {
          state.currentWeekView = weeksWithTasks.sort((a, b) => a - b)[0];
        } else {
          state.currentWeekView = 1;
        }
      } else {
        state.currentWeekView = 1;
      }

      storage.set('uqu_plan_v5', state);
    }


    if (els.planTitle) els.planTitle.value = state.planTitle || 'خطة دراسة الفصل';
    renderCourses();
    renderChips();
    renderWeekNav();
    renderPlan();
    renderTasksMiniList();
    updateStats();
  })();
}


  // =================================================================
  // 7. LOCATIONS PAGE — ADVANCED LOCATION SYSTEM (from locations.html)
  // =================================================================

  function initLocationsPage() {
    if (!document.getElementById('roomInput')) return;

    (function () {
      const buildings = {
        '21': { name: 'كلية الحاسب', lat: 21.48635, lng: 39.24599 },
        '14': { name: 'كلية الهندسة', lat: 21.4868, lng: 39.24755 },
        '7': { name: 'العمادة', lat: 21.4877, lng: 39.2442 }
      };

      const roomInput = document.getElementById('roomInput');
      const resultCard = document.getElementById('resultCard');
      const mapFrame = document.getElementById('mapFrame');
      const mapPlaceholder = document.getElementById('mapPlaceholder');

      const resTitle = document.getElementById('resTitle');
      const resSubtitle = document.getElementById('resSubtitle');
      const resRoomNum = document.getElementById('resRoomNum');
      const qrImage = document.getElementById('qrImage');

      let currentLat = 0,
        currentLng = 0;

      window.simulateSearch = function (val) {
        if (val) roomInput.value = val;
        const code = roomInput.value.trim();

        const parts = code.split(/[-.]/);

        const buildingCode = parts[0];
        const info = buildings[buildingCode];

        if (info) {
          resultCard.classList.add('active');
          mapPlaceholder.style.display = 'none';

          resTitle.textContent = info.name;
          resSubtitle.textContent = `مبنى ${buildingCode} • الدور ${
            parts[1] || '?'
          }`;
          resRoomNum.textContent = parts[2] || 'عام';

          currentLat = info.lat;
          currentLng = info.lng;
          const mapUrl = `https://www.google.com/maps?q=${info.lat},${info.lng}&z=19&output=embed`;
          mapFrame.src = mapUrl;

          qrImage.style.backgroundImage = `url('https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(
            code
          )}')`;
        } else {
          alert(
            'المبنى غير موجود في قاعدة البيانات التجريبية (جرب 21, 14, 7)'
          );
        }
      };

      document.getElementById('searchBtn').onclick = () => simulateSearch();
      roomInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') simulateSearch();
      });

      window.openMapLink = function () {
        if (currentLat)
          window.open(
            `https://www.google.com/maps/search/?api=1&query=${currentLat},${currentLng}`,
            '_blank'
          );
      };

      window.copyResult = function () {
        navigator.clipboard.writeText(roomInput.value);
        alert('تم نسخ الرمز: ' + roomInput.value);
      };

      window.toggleAR = function () {
        alert('ميزة الواقع المعزز (AR) قادمة قريباً في الإصدار 2.0! 🕶️');
      };

      window.clearHistory = function () {
        document.getElementById('historyList').innerHTML =
          '<p class="muted" style="text-align:center; padding:10px; font-size:0.8rem">السجل فارغ</p>';
      };
    })();
  }

// =================================================================
// 8. PROFILE PAGE — WIZARD (from profile.html) + أسئلة إضافية
// =================================================================

function initProfileWizard() {
  if (!document.getElementById('step1')) return;

  let profileData = {
    basic: {},
    learning: {},
    goals: {},
    courses: []
  };

  const saved = localStorage.getItem('uqu_profile_v2');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      profileData = { ...profileData, ...parsed };
    } catch (e) {
      console.warn('Profile parse error', e);
    }
  }

  // -----------------------------
  // التنقل بين الخطوات
  // -----------------------------
  window.nextStep = function (stepNum) {
    if (stepNum === 2) {
      const name = document.getElementById('pName').value.trim();
      if (!name) return alert('الرجاء كتابة الاسم أولاً');
    }

    document
      .querySelectorAll('.wizard-step')
      .forEach((el) => el.classList.remove('active'));
    const cur = document.getElementById('step' + stepNum);
    if (cur) cur.classList.add('active');

    for (let i = 1; i <= 4; i++) {
      const dot = document.getElementById('dot' + i);
      if (!dot) continue;
      if (i < stepNum) {
        dot.className = 'step-dot done';
        dot.innerHTML = '✓';
      } else if (i === stepNum) {
        dot.className = 'step-dot active';
        dot.innerHTML = i;
      } else {
        dot.className = 'step-dot';
        dot.innerHTML = i;
      }
    }
  };

  window.prevStep = function (stepNum) {
    window.nextStep(stepNum);
  };

  // -----------------------------
  // اختيار من الكروت (select-card)
  // -----------------------------
  window.selectOption = function (category, value, el) {
    el.parentNode
      .querySelectorAll('.select-card')
      .forEach((c) => c.classList.remove('selected'));
    el.classList.add('selected');

    const hiddenId =
      'p' + category.charAt(0).toUpperCase() + category.slice(1);
    const hidden = document.getElementById(hiddenId);
    if (hidden) hidden.value = value;
  };

  // -----------------------------
  // المواد
  // -----------------------------
  window.addCourseToList = function () {
    const name = document.getElementById('newCourseName').value.trim();
    const code = document.getElementById('newCourseCode').value.trim();
    const credits =
      parseInt(document.getElementById('newCourseCredits').value) || null;
    const type = document.getElementById('newCourseType').value;
    const date = document.getElementById('newCourseDate').value;
    const diff = document.getElementById('newCourseDiff').value;
    const current =
      parseInt(document.getElementById('newCourseCurrent').value) || 0;
    const target =
      parseInt(document.getElementById('newCourseTarget').value) || 100;

    if (!name) return alert('أدخل اسم المادة');

    profileData.courses.push({
      id: Date.now().toString(),
      name,
      code,
      creditHours: credits,
      difficulty: diff,
      type,
      examDate: date,
      currentProgress: current,
      targetProgress: target
    });

    renderCourses();

    document.getElementById('newCourseName').value = '';
    document.getElementById('newCourseCode').value = '';
    document.getElementById('newCourseCredits').value = '';
    document.getElementById('newCourseDate').value = '';
    document.getElementById('newCourseCurrent').value = '0';
    document.getElementById('newCourseTarget').value = '100';
  };

  window.removeCourse = function (idx) {
    profileData.courses.splice(idx, 1);
    renderCourses();
  };

  function renderCourses() {
    const container = document.getElementById('coursesListDisplay');
    if (!container) return;
    if (profileData.courses.length === 0) {
      container.innerHTML =
        '<p class="muted" style="text-align:center;">لم تضف مواد بعد.</p>';
      return;
    }
    container.innerHTML = '';
    profileData.courses.forEach((c, idx) => {
      const div = document.createElement('div');
      div.className = 'course-item';
      const diffLabel =
        c.difficulty === 'hard'
          ? 'صعبة'
          : c.difficulty === 'medium'
          ? 'متوسطة'
          : 'سهلة';
      const typeLabel =
        c.type === 'lab' ? 'عملي' : c.type === 'project' ? 'مشروع' : 'نظري';

      div.innerHTML = `
        <div>
          <strong>${c.name}</strong>
          <span style="font-size:0.8rem; color:var(--muted); margin-right:8px;">
            ${c.code || ''}
          </span>
          <div style="font-size:0.78rem; color:var(--muted); margin-top:4px;">
            درجة الصعوبة: ${diffLabel} • النوع: ${typeLabel} • 
            ${c.creditHours ? c.creditHours + ' ساعات معتمدة • ' : ''}
            التقدم: ${c.currentProgress || 0}% → ${c.targetProgress || 100}%
          </div>
          <div style="font-size:0.78rem; color:var(--muted);">
            الاختبار النهائي: ${c.examDate || 'لم يحدد'}
          </div>
        </div>
        <button onclick="removeCourse(${idx})"
          style="color:var(--danger); background:none; border:none; cursor:pointer;">✕</button>
      `;
      container.appendChild(div);
    });
  }

  // -----------------------------
  // حفظ البروفايل وإنشاء البلان
  // -----------------------------
  window.saveProfileAndFinish = function () {
    const todayIso = new Date().toISOString().split('T')[0];

    // ====== 0) قراءة حقول المعدّل والساعات (بما فيها ساعات خطة الترم) ======
    const gpaNowInput = document.getElementById('pGpaNow');
    const gpaTargetInput = document.getElementById('pGpaTarget');
    const earnedInput = document.getElementById('pEarnedHours');
    const planInput = document.getElementById('pPlanHours');
    const termPlanInput = document.getElementById('pTermPlanHours');

    const currentGpa =
      gpaNowInput && gpaNowInput.value
        ? parseFloat(gpaNowInput.value)
        : null;

    const targetGpa =
      gpaTargetInput && gpaTargetInput.value
        ? parseFloat(gpaTargetInput.value)
        : null;

    const earnedHours =
      earnedInput && earnedInput.value
        ? parseInt(earnedInput.value)
        : 0;

    const planHours =
      planInput && planInput.value
        ? parseInt(planInput.value)
        : 130; // افتراضي

    const termPlanHours =
      termPlanInput && termPlanInput.value
        ? parseInt(termPlanInput.value)
        : null; // نخليه null إذا ما عبّاه

    // 1) basic
    const weeksVal = parseInt(document.getElementById('pWeeks').value) || 16;

    profileData.basic = {
      name: document.getElementById('pName').value.trim(),
      university: document.getElementById('pUniversity').value.trim(),
      major: document.getElementById('pMajor').value.trim(),
      level: document.getElementById('pLevel').value,
      studyType: document.getElementById('pStudyType').value,
      workStatus: document.getElementById('pWorkStatus').value,
      semStart:
        document.getElementById('semStartDate').value || todayIso,
      weeks: weeksVal,
      currentGpa: currentGpa // احتياطي لو احتجناه في الداشبورد مثلاً
    };

    // 2) learning
    profileData.learning = {
      speed: document.getElementById('pSpeed').value,
      focusMinutes:
        parseInt(document.getElementById('pFocus').value) || 45,
      preferredTime: document.getElementById('pTime').value,
      preferredEnv: document.getElementById('pEnv').value,
      style: document.getElementById('pStyle').value,
      memorization: document.getElementById('pMemorization').value,
      group: document.getElementById('pGroup').value,
      maxDailySessions:
        parseInt(
          document.getElementById('pMaxDailySessions').value
        ) || null,
      maxWeeklyHours:
        parseInt(
          document.getElementById('pMaxWeeklyHours').value
        ) || null,
      stressLevel:
        parseInt(document.getElementById('pStress').value) || 3,
      blockedTimes: document
        .getElementById('pBlockedTimes')
        .value.trim()
    };

    // 3) goals — بيانات المعدّل والساعات
    const priorityEl = document.getElementById('pGoal');

    profileData.goals = {
      currentGpa: currentGpa,        // المعدل التراكمي الحالي
      targetGpa: targetGpa,          // المعدل المستهدف
      earnedHours: earnedHours,      // الساعات المنجزة حتى الآن (كل الفصول)
      planHours: planHours,          // إجمالي ساعات الخطة
      termPlanHours: termPlanHours,  // ساعات خطة هذا الفصل الحالي
      priority: priorityEl ? priorityEl.value : 'raise',
      focusCourseIds: []
    };

    profileData.courses = profileData.courses || [];

    // حفظ في localStorage
    try {
      localStorage.setItem('uqu_profile_v2', JSON.stringify(profileData));
    } catch (e) {
      console.warn('Error saving profileData', e);
    }

    // إنشاء بلان مبدئي مبني على هذا البروفايل
    initSmartPlan(profileData);

    if (window.__ui && typeof window.__ui.showToast === 'function') {
      window.__ui.showToast(
        'تم حفظ البروفايل وتحديث إعدادات الخطة ✅',
        'success'
      );
    }

    window.location.href = 'plan.html';
  };

  // -----------------------------
  // تهيئة البلان الذكي من البروفايل
  // -----------------------------
  function initSmartPlan(profile) {
    const basic = profile.basic || {};
    const learning = profile.learning || {};
    const weeks = basic.weeks || 16;

    const smartPlan = {
      planTitle:
        basic.name && basic.major
          ? `خطة ${basic.name} - ${basic.major}`
          : 'خطة دراسة الفصل',
      sessionMin: learning.focusMinutes || 60,
      weeks: weeks,
      planStart: basic.semStart,
      courses: (profile.courses || []).map((c) => ({
        id: c.id,
        name: c.name,
        color: '#6366f1',
        examDate: c.examDate,
        difficulty: c.difficulty,
        currentProgress: c.currentProgress || 0,
        progressPerSession: calculateProgressPerSession(
          c.difficulty,
          learning.speed || 'normal'
        )
      })),
      slots: [],
      plan: []
    };

    try {
      localStorage.setItem('uqu_plan_v5', JSON.stringify(smartPlan));
    } catch (e) {
      console.warn('Error saving smartPlan', e);
    }
  }

  function calculateProgressPerSession(difficulty, speed) {
    let base = 5;
    if (difficulty === 'easy') base = 8;
    if (difficulty === 'hard') base = 3;

    if (speed === 'fast') base *= 1.2;
    if (speed === 'slow') base *= 0.8;

    return Math.round(base * 10) / 10;
  }

  // -----------------------------
  // إعادة عرض المواد إن وجدت في التخزين
  // -----------------------------
  if (profileData.courses && profileData.courses.length) {
    renderCourses();
  }

  // تعبئة بعض الحقول من التخزين لو موجودة
  try {
    if (profileData.basic) {
      const b = profileData.basic;
      if (b.name && document.getElementById('pName'))
        document.getElementById('pName').value = b.name;
      if (b.university && document.getElementById('pUniversity'))
        document.getElementById('pUniversity').value = b.university;
      if (b.major && document.getElementById('pMajor'))
        document.getElementById('pMajor').value = b.major;
      if (b.level && document.getElementById('pLevel'))
        document.getElementById('pLevel').value = b.level;
      if (b.studyType && document.getElementById('pStudyType'))
        document.getElementById('pStudyType').value = b.studyType;
      if (b.workStatus && document.getElementById('pWorkStatus'))
        document.getElementById('pWorkStatus').value = b.workStatus;
      if (b.semStart && document.getElementById('semStartDate'))
        document.getElementById('semStartDate').value = b.semStart;
      if (b.weeks && document.getElementById('pWeeks'))
        document.getElementById('pWeeks').value = b.weeks;
    }

    if (profileData.goals) {
      const g = profileData.goals;
      if (g.currentGpa != null && document.getElementById('pGpaNow'))
        document.getElementById('pGpaNow').value = g.currentGpa;
      if (g.targetGpa != null && document.getElementById('pGpaTarget'))
        document.getElementById('pGpaTarget').value = g.targetGpa;
      if (g.earnedHours != null && document.getElementById('pEarnedHours'))
        document.getElementById('pEarnedHours').value = g.earnedHours;
      if (g.planHours != null && document.getElementById('pPlanHours'))
        document.getElementById('pPlanHours').value = g.planHours;
      if (
        g.termPlanHours != null &&
        document.getElementById('pTermPlanHours')
      )
        document.getElementById('pTermPlanHours').value = g.termPlanHours;
      if (g.priority && document.getElementById('pGoal'))
        document.getElementById('pGoal').value = g.priority;
    }

    if (profileData.learning) {
      const l = profileData.learning;
      if (l.focusMinutes && document.getElementById('pFocus')) {
        document.getElementById('pFocus').value = l.focusMinutes;
        const fv = document.getElementById('focusVal');
        if (fv) fv.textContent = l.focusMinutes + ' دقيقة';
      }
      if (
        l.maxDailySessions &&
        document.getElementById('pMaxDailySessions')
      )
        document.getElementById('pMaxDailySessions').value =
          l.maxDailySessions;
      if (
        l.maxWeeklyHours &&
        document.getElementById('pMaxWeeklyHours')
      )
        document.getElementById('pMaxWeeklyHours').value =
          l.maxWeeklyHours;
      if (l.stressLevel && document.getElementById('pStress')) {
        document.getElementById('pStress').value = l.stressLevel;
        const sv = document.getElementById('stressVal');
        if (sv) sv.textContent = l.stressLevel + ' / 5';
      }
      if (l.blockedTimes && document.getElementById('pBlockedTimes'))
        document.getElementById('pBlockedTimes').value = l.blockedTimes;
    }
  } catch (e) {
    console.warn('Profile prefill error', e);
  }
}

  // =================================================================
  // 9. MAIN BOOTSTRAPPER (APP STARTUP)
  // =================================================================

  class App {
    static start() {
      console.log(
        '%c UQU Academic Assistant v5.0 ',
        'background: #6366f1; color: #fff; padding: 4px; border-radius: 4px;'
      );

      new UIManager();

      const page = document.body.dataset.page;
      switch (page) {
        case 'dashboard':
          new DashboardController();
          break;
        case 'chat':
          new ChatController();
          break;
        case 'gpa':
          new GPAController();
          break;
        case 'plan':
          initPlanPage();
          break;
        case 'locations':
          initLocationsPage();
          break;
        case 'profile':
          new ProfileController(); // لو عندك فورم v1
          initProfileWizard(); // الـ Wizard الجديد
          break;
      }
    }
  }

  document.addEventListener('DOMContentLoaded', App.start);
})();
