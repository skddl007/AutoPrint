// Shared marketing header, scroll animations, FAQ accordion, and shop code launcher.
(function () {
  const nav = document.getElementById("site-nav");
  const toggle = document.getElementById("nav-toggle");
  const menu = document.getElementById("nav-menu");

  if (nav) {
    const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 10);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  if (toggle && menu) {
    toggle.addEventListener("click", () => {
      const open = menu.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    menu.querySelectorAll("a").forEach(a => {
      a.addEventListener("click", () => {
        menu.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // Scroll-triggered reveal animations
  const reveals = document.querySelectorAll(".reveal");
  if (reveals.length) {
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("in-view");
            io.unobserve(e.target);
          }
        }
      }, { threshold: 0.12, rootMargin: "0px 0px -32px 0px" });
      reveals.forEach(el => io.observe(el));
    } else {
      reveals.forEach(el => el.classList.add("in-view"));
    }
  }

  // FAQ accordion
  document.querySelectorAll(".faq-q").forEach(btn => {
    btn.addEventListener("click", () => {
      const item = btn.closest(".faq-item");
      const wasOpen = item.classList.contains("open");
      document.querySelectorAll(".faq-item.open").forEach(i => i.classList.remove("open"));
      if (!wasOpen) item.classList.add("open");
    });
  });

  // Optional shop code quick launcher on home page
  const finder = document.getElementById("shop-finder");
  if (finder) {
    finder.addEventListener("submit", e => {
      e.preventDefault();
      const raw = document.getElementById("shop-slug").value.trim();
      if (!raw) return;
      const slug = raw.replace(/^.*\/s\//, "").replace(/^.*slug=/, "").split(/[?#&/]/)[0].trim();
      if (slug) location.href = "/s/" + encodeURIComponent(slug);
    });
  }

  // Interactive Dummy QR -> Pay -> Auto-Print Demo Flow
  const flowRoot = document.getElementById("demo-flow");
  if (flowRoot) {
    const s1 = document.getElementById("flow-step-1");
    const s2 = document.getElementById("flow-step-2");
    const s3 = document.getElementById("flow-step-3");
    const a1 = document.getElementById("flow-arrow-1");
    const a2 = document.getElementById("flow-arrow-2");
    const b1 = document.getElementById("badge-step-1");
    const b2 = document.getElementById("badge-step-2");
    const b3 = document.getElementById("badge-step-3");
    const tabs = flowRoot.querySelectorAll(".flow-tab");
    const scanBtn = document.getElementById("demo-scan-btn");
    const payBtn = document.getElementById("demo-pay-btn");
    const resetBtn = document.getElementById("demo-reset-btn");
    const modeEl = document.getElementById("demo-mode");
    const copiesEl = document.getElementById("demo-copies");
    const totalEl = document.getElementById("demo-total");
    const sheetEl = document.getElementById("demo-sheet");
    const statusEl = document.getElementById("demo-print-status");
    const noteEl = document.getElementById("demo-print-note");

    let timers = [];
    let autoTimer = null;
    let currentStep = 1;
    let paid = false;

    const AUTO_STEP_MS = 2200;
    const AUTO_DONE_HOLD_MS = 4000;
    const IDLE_RESUME_MS = 6000;

    function clearTimers() {
      timers.forEach(clearTimeout);
      timers = [];
    }

    function clearAutoTimer() {
      if (autoTimer) {
        clearTimeout(autoTimer);
        autoTimer = null;
      }
    }

    function isInputFocused() {
      const active = document.activeElement;
      return active === modeEl || active === copiesEl;
    }

    function scheduleAutoStep(delayMs, fn) {
      clearAutoTimer();
      autoTimer = setTimeout(fn, delayMs);
    }

    function calcAmount() {
      const pages = 3;
      const copies = Math.min(20, Math.max(1, parseInt(copiesEl.value, 10) || 1));
      const rate = modeEl.value === "color" ? 10 : 2;
      const total = (pages * copies * rate).toFixed(2);
      totalEl.textContent = "₹" + total;
      if (!paid) payBtn.textContent = `Pay ₹${total} via UPI →`;
      return total;
    }

    function setBadge(el, text, cls) {
      el.className = "badge" + (cls ? " " + cls : "");
      el.textContent = text;
    }

    function syncTabs(activeStep, completedUpTo) {
      tabs.forEach(tab => {
        const n = Number(tab.dataset.step);
        tab.classList.toggle("active", n === activeStep);
        tab.classList.toggle("done", n <= completedUpTo && n !== activeStep);
      });
    }

    function goStep1() {
      clearTimers();
      currentStep = 1;
      paid = false;
      calcAmount();
      s1.className = "flow-step is-active";
      s2.className = "flow-step";
      s3.className = "flow-step";
      a1.classList.remove("lit");
      a2.classList.remove("lit");
      setBadge(b1, "Ready", "good");
      setBadge(b2, "Waiting", "");
      setBadge(b3, "Idle", "");
      scanBtn.textContent = "Scan QR →";
      payBtn.disabled = false;
      sheetEl.classList.remove("out");
      statusEl.className = "flow-status-pill";
      statusEl.textContent = "Waiting for payment";
      noteEl.textContent = "Windows Agent picks up paid jobs in <3s and deletes files after 30 min.";
      syncTabs(1, 0);
    }

    function goStep2() {
      clearTimers();
      currentStep = 2;
      s1.className = "flow-step is-done";
      s2.className = "flow-step is-active";
      s3.className = "flow-step";
      a1.classList.add("lit");
      a2.classList.remove("lit");
      setBadge(b1, "Scanned ✓", "good");
      setBadge(b2, "Choose & Pay", "warn");
      setBadge(b3, "Idle", "");
      scanBtn.textContent = "QR Scanned ✓";
      syncTabs(2, 1);
    }

    function goStep3() {
      clearTimers();
      currentStep = 3;
      paid = true;
      const total = calcAmount();
      s1.className = "flow-step is-done";
      s2.className = "flow-step is-done";
      s3.className = "flow-step is-active";
      a1.classList.add("lit");
      a2.classList.add("lit");
      setBadge(b1, "Scanned ✓", "good");
      setBadge(b2, `Paid ₹${total} ✓`, "good");
      setBadge(b3, "QUEUED", "warn");
      payBtn.textContent = `Paid ₹${total} via UPI ✓`;
      payBtn.disabled = true;
      sheetEl.classList.remove("out");
      statusEl.className = "flow-status-pill printing";
      statusEl.textContent = "QUEUED · Sending to Windows Agent…";
      syncTabs(3, 2);

      timers.push(setTimeout(() => {
        setBadge(b3, "PRINTING", "warn");
        statusEl.textContent = "PRINTING · Silent A4 print…";
        sheetEl.classList.add("out");
      }, 650));

      timers.push(setTimeout(() => {
        s3.className = "flow-step is-done";
        setBadge(b3, "SENT TO PRINTER", "good");
        statusEl.className = "flow-status-pill done";
        statusEl.textContent = "Printed! Ready at counter ✓";
        noteEl.textContent = "Done! Auto-delete timer (30:00) started for privacy.";
        syncTabs(3, 3);
      }, 1550));
    }

    function runAutoPlay() {
      if (isInputFocused()) {
        scheduleAutoStep(IDLE_RESUME_MS, runAutoPlay);
        return;
      }
      goStep1();
      scheduleAutoStep(AUTO_STEP_MS, () => {
        goStep2();
        scheduleAutoStep(AUTO_STEP_MS, () => {
          goStep3();
          scheduleAutoStep(AUTO_DONE_HOLD_MS, runAutoPlay);
        });
      });
    }

    function pauseAutoPlayAndResumeLater() {
      clearAutoTimer();
      if (!isInputFocused()) {
        scheduleAutoStep(IDLE_RESUME_MS, runAutoPlay);
      }
    }

    modeEl.addEventListener("focus", clearAutoTimer);
    copiesEl.addEventListener("focus", clearAutoTimer);
    modeEl.addEventListener("blur", pauseAutoPlayAndResumeLater);
    copiesEl.addEventListener("blur", pauseAutoPlayAndResumeLater);

    modeEl.addEventListener("change", () => {
      calcAmount();
      pauseAutoPlayAndResumeLater();
    });
    copiesEl.addEventListener("input", () => {
      calcAmount();
      pauseAutoPlayAndResumeLater();
    });
    scanBtn.addEventListener("click", () => {
      goStep2();
      pauseAutoPlayAndResumeLater();
    });
    payBtn.addEventListener("click", () => {
      if (currentStep < 2) goStep2();
      payBtn.disabled = true;
      payBtn.textContent = "Confirming Razorpay UPI…";
      timers.push(setTimeout(goStep3, 450));
      pauseAutoPlayAndResumeLater();
    });
    resetBtn.addEventListener("click", () => {
      goStep1();
      pauseAutoPlayAndResumeLater();
    });

    tabs.forEach(tab => {
      tab.addEventListener("click", () => {
        const step = Number(tab.dataset.step);
        if (step === 1) goStep1();
        else if (step === 2) goStep2();
        else goStep3();
        pauseAutoPlayAndResumeLater();
      });
    });

    calcAmount();
    runAutoPlay();
  }
})();
