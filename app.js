(() => {
  const APK_URL = "https://github.com/azcvyhnb-cpu/antigravity-web/releases/download/v2.40.1/Antigravity-v2.40.1.apk";
  const SHA256 = "e4c85798c93bc3403b9ea8b3fce4bfa0126719ddd8b0e9dcfa4728a7b703b67e";

  const body = document.body;
  const btnTogglePanel = document.getElementById("btnTogglePanel");
  const btnClosePanel = document.getElementById("btnClosePanel");
  const edgeHandle = document.getElementById("edgeHandle");
  const sideBackdrop = document.getElementById("sideBackdrop");
  const heroShortcutBtn = document.getElementById("heroShortcutBtn");
  const spInstallPwaBtn = document.getElementById("spInstallPwaBtn");
  const spOpenInChromeBtn = document.getElementById("spOpenInChromeBtn");
  const shortcutGuide = document.getElementById("shortcutGuide");
  const pwaStatusPill = document.getElementById("pwaStatusPill");
  const pwaStatusText = document.getElementById("pwaStatusText");
  const copyShaBox = document.getElementById("copyShaBox");
  const btnCopyWebUrl = document.getElementById("btnCopyWebUrl");
  const btnCopyApkUrl = document.getElementById("btnCopyApkUrl");
  const btnShare = document.getElementById("btnShare");
  const toastEl = document.getElementById("toast");

  let deferredPrompt = null;
  let toastTimer = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 3200);
  }

  function isMobileViewport() {
    return window.matchMedia("(max-width: 960px)").matches;
  }

  function openPanel() {
    if (isMobileViewport()) {
      body.classList.add("panel-open");
    } else {
      body.classList.remove("panel-closed");
    }
  }

  function closePanel() {
    if (isMobileViewport()) {
      body.classList.remove("panel-open");
    } else {
      body.classList.add("panel-closed");
    }
  }

  function togglePanel() {
    if (isMobileViewport()) {
      body.classList.toggle("panel-open");
    } else {
      body.classList.toggle("panel-closed");
    }
  }

  btnTogglePanel.addEventListener("click", togglePanel);
  btnClosePanel.addEventListener("click", closePanel);
  edgeHandle.addEventListener("click", openPanel);
  sideBackdrop.addEventListener("click", closePanel);

  // Check URL parameters (?panel=open or ?action=install-apk)
  const params = new URLSearchParams(window.location.search);
  if (params.get("panel") === "open") {
    openPanel();
  }
  if (params.get("action") === "install-apk") {
    showToast("กำลังเริ่มดาวน์โหลด Antigravity-v2.40.1.apk...");
    window.location.href = APK_URL;
  }

  // Register Service Worker for Chrome PWA Install & Offline Shortcut
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("./sw.js", { scope: "./" })
        .then(() => {
          updatePwaStatus();
        })
        .catch(() => {
          pwaStatusText.textContent = "เปิดผ่าน HTTPS ใน Chrome เพื่อติดตั้งทางลัด";
        });
    });
  }

  function isStandalone() {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true
    );
  }

  function updatePwaStatus() {
    if (isStandalone()) {
      pwaStatusPill.classList.add("ready");
      pwaStatusText.textContent = "ติดตั้งเป็นทางลัดแอปบนหน้าจอแล้ว (Standalone)";
      spInstallPwaBtn.textContent = "✓ สร้างทางลัดเรียบร้อยแล้ว";
      heroShortcutBtn.textContent = "✓ เปิดใช้งานจากทางลัดแล้ว";
      return;
    }
    if (deferredPrompt) {
      pwaStatusPill.classList.add("ready");
      pwaStatusText.textContent = "พร้อมสร้างทางลัดและติดตั้งใน Chrome 1 คลิก!";
      spInstallPwaBtn.textContent = "⚡ ติดตั้ง & สร้างทางลัด Chrome ทันที";
      heroShortcutBtn.textContent = "＋ ติดตั้ง & สร้างทางลัด Chrome ทันที";
    } else {
      pwaStatusPill.classList.add("ready");
      pwaStatusText.textContent = "พร้อมใช้งาน PWA · แตะปุ่มเพื่อสร้างทางลัด Chrome";
    }
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    updatePwaStatus();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    shortcutGuide.classList.remove("show");
    updatePwaStatus();
    showToast("ติดตั้งทางลัด Antigravity ลงหน้าจอเรียบร้อย!");
  });

  async function triggerShortcutInstall() {
    openPanel();
    if (isStandalone()) {
      showToast("แอปเว็บถูกติดตั้งเป็นทางลัดบนหน้าจออยู่แล้ว");
      return;
    }
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice && choice.outcome === "accepted") {
        showToast("กำลังสร้างทางลัด Antigravity ลงใน Chrome...");
      } else {
        showToast("ยกเลิกการสร้างทางลัด — กดใหม่อีกครั้งได้ตลอด");
      }
      deferredPrompt = null;
      updatePwaStatus();
    } else {
      shortcutGuide.classList.toggle("show");
      showToast("แตะ ⋮ มุมขวาบน Chrome → เพิ่มลงในหน้าจอหลัก / สร้างทางลัด");
    }
  }

  heroShortcutBtn.addEventListener("click", triggerShortcutInstall);
  spInstallPwaBtn.addEventListener("click", triggerShortcutInstall);

  // Open directly in Chrome via Android intent:// if user is in another in-app browser
  spOpenInChromeBtn.addEventListener("click", () => {
    const cleanUrl = window.location.href.replace(/^https?:\/\//, "");
    const isAndroid = /Android/i.test(navigator.userAgent);
    if (isAndroid) {
      window.location.href = `intent://${cleanUrl}#Intent;scheme=https;package=com.android.chrome;end`;
      showToast("กำลังเปิดหน้านี้ในแอป Google Chrome...");
    } else {
      copyText(window.location.href, "คัดลอกลิงก์แล้ว — วางเปิดใน Chrome ได้เลย");
    }
  });

  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(okMsg);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      showToast(okMsg);
    }
  }

  copyShaBox.addEventListener("click", () => copyText(SHA256, "คัดลอกค่า SHA-256 แล้ว"));
  btnCopyWebUrl.addEventListener("click", () => copyText(window.location.href, "คัดลอกลิงก์หน้าเว็บแล้ว"));
  btnCopyApkUrl.addEventListener("click", () => copyText(APK_URL, "คัดลอกลิงก์โหลด APK ตรงแล้ว"));

  btnShare.addEventListener("click", async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Antigravity v2.40.1 (Android)",
          text: "ดาวน์โหลด Antigravity v2.40.1 พร้อมสร้างทางลัดบน Chrome",
          url: window.location.href
        });
      } catch {
        // user cancelled share
      }
    } else {
      copyText(window.location.href, "คัดลอกลิงก์เพื่อแชร์แล้ว");
    }
  });

  for (const id of ["heroApkBtn", "spInstallApkBtn"]) {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("click", () => {
        showToast("กำลังดาวน์โหลด Antigravity-v2.40.1.apk (132 MB)...");
      });
    }
  }

  updatePwaStatus();
})();
