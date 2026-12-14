(() => {
  "use strict";

  const STORAGE_KEYS = {
    CONFIG: "agy_web_config_v2",
    CHATS: "agy_web_chats_v2",
    ACTIVE_CHAT: "agy_web_active_chat_v2",
    FILES: "agy_web_files_v2",
    ACTIVE_FILE: "agy_web_active_file_v2",
  };

  const PROVIDER_DEFAULTS = {
    gemini: {
      label: "Gemini",
      model: "gemini-2.5-flash",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    },
    openrouter: {
      label: "OpenRouter",
      model: "google/gemini-2.5-flash",
      baseUrl: "https://openrouter.ai/api/v1/chat/completions",
    },
    groq: {
      label: "Groq",
      model: "llama-3.3-70b-versatile",
      baseUrl: "https://api.groq.com/openai/v1/chat/completions",
    },
    deepseek: {
      label: "DeepSeek",
      model: "deepseek-chat",
      baseUrl: "https://api.deepseek.com/v1/chat/completions",
    },
    openai: {
      label: "OpenAI",
      model: "gpt-4o-mini",
      baseUrl: "https://api.openai.com/v1/chat/completions",
    },
    ollama: {
      label: "Custom/Ollama",
      model: "qwen2.5-coder:7b",
      baseUrl: "http://127.0.0.1:11434/v1/chat/completions",
    },
  };

  const DEFAULT_SYSTEM_PROMPT =
    "You are Antigravity Web Studio AI, a sharp senior software engineer and creative builder. " +
    "Respond concisely in the user's language (Thai if user writes Thai). " +
    "When building web apps/games, provide clean complete HTML/CSS/JS inside fenced ```html code blocks so the user can 1-tap Run Preview.";

  const DEFAULT_FILES = {
    "index.html": `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Antigravity Starter</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <div class="box">
    <h1>Antigravity Web Studio</h1>
    <p>แก้ไขไฟล์นี้ในแท็บ โค้ด หรือสั่ง AI สร้างเว็บ/เกมให้ได้เลย!</p>
    <button id="btn">คลิกทดสอบ (<span id="cnt">0</span>)</button>
  </div>
  <script src="app.js"></script>
</body>
</html>`,
    "styles.css": `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at top, #18223a, #0b0e16);
  color: #f4f7ff;
  font-family: system-ui, sans-serif;
}
.box {
  text-align: center;
  padding: 28px;
  border-radius: 18px;
  background: rgba(255,255,255,0.06);
  border: 1px solid rgba(255,255,255,0.14);
  max-width: 90vw;
}
button {
  margin-top: 12px;
  padding: 11px 20px;
  border-radius: 11px;
  border: none;
  background: linear-gradient(135deg, #5c9eff, #7d6bff);
  color: #fff;
  font-weight: 700;
  font-size: 15px;
  cursor: pointer;
}`,
    "app.js": `let count = 0;
const btn = document.getElementById("btn");
const cnt = document.getElementById("cnt");
btn.addEventListener("click", () => {
  count++;
  cnt.textContent = count;
  console.log("Clicked button -> count =", count);
});
console.log("Antigravity Live Preview Ready!");`,
    "README.md": `# Antigravity Web Workspace\n\nพิมพ์สั่ง AI ในแท็บแชท หรือกดสร้างไฟล์ใหม่ในช่องด้านข้างได้เลย!\n`,
  };

  // ==================== STATE ====================
  let config = loadJson(STORAGE_KEYS.CONFIG, {
    provider: "gemini",
    model: PROVIDER_DEFAULTS.gemini.model,
    baseUrl: PROVIDER_DEFAULTS.gemini.baseUrl,
    apiKey: "",
    systemPrompt: DEFAULT_SYSTEM_PROMPT,
  });

  let chats = loadJson(STORAGE_KEYS.CHATS, []);
  let activeChatId = localStorage.getItem(STORAGE_KEYS.ACTIVE_CHAT) || "";
  let files = loadJson(STORAGE_KEYS.FILES, null) || { ...DEFAULT_FILES };
  let activeFile = localStorage.getItem(STORAGE_KEYS.ACTIVE_FILE) || "index.html";
  if (!files[activeFile]) activeFile = Object.keys(files)[0] || "index.html";

  let pendingAttachments = []; // { name, type, isImage, text?, dataUrl?, mimeType? }
  let abortController = null;
  let isGenerating = false;
  let deferredPrompt = null;
  let toastTimer = null;

  // ==================== DOM REFS ====================
  const $ = (id) => document.getElementById(id);
  const body = document.body;
  const sidebarBackdrop = $("sidebarBackdrop");
  const btnOpenSidebar = $("btnOpenSidebar");
  const btnCloseSidebar = $("btnCloseSidebar");
  const btnNewChat = $("btnNewChat");
  const btnInstallShortcut = $("btnInstallShortcut");
  const chatList = $("chatList");
  const fileList = $("fileList");
  const btnNewFile = $("btnNewFile");
  const btnImportFile = $("btnImportFile");
  const fileImportInput = $("fileImportInput");
  const btnExportZip = $("btnExportZip");

  const cfgProvider = $("cfgProvider");
  const cfgModel = $("cfgModel");
  const cfgBaseUrl = $("cfgBaseUrl");
  const cfgBaseUrlWrap = $("cfgBaseUrlWrap");
  const cfgApiKey = $("cfgApiKey");
  const cfgSystem = $("cfgSystem");
  const btnSaveSettings = $("btnSaveSettings");
  const sbKeyDot = $("sbKeyDot");
  const sbKeyStatus = $("sbKeyStatus");
  const btnModelPill = $("btnModelPill");

  const chatScroll = $("chatScroll");
  const chatContainer = $("chatContainer");
  const attachRow = $("attachRow");
  const btnAttach = $("btnAttach");
  const chatAttachInput = $("chatAttachInput");
  const promptInput = $("promptInput");
  const btnSend = $("btnSend");

  const editorFilename = $("editorFilename");
  const codeEditor = $("codeEditor");
  const btnEditorSave = $("btnEditorSave");
  const btnEditorRun = $("btnEditorRun");
  const btnEditorAskAi = $("btnEditorAskAi");
  const btnEditorDownload = $("btnEditorDownload");

  const previewStage = $("previewStage");
  const previewFrame = $("previewFrame");
  const consoleBody = $("consoleBody");
  const btnPreviewReload = $("btnPreviewReload");
  const btnPreviewMobile = $("btnPreviewMobile");
  const btnPreviewNewTab = $("btnPreviewNewTab");
  const btnClearConsole = $("btnClearConsole");

  const installModal = $("installModal");
  const btnCloseInstallModal = $("btnCloseInstallModal");
  const btnOpenChromeIntent = $("btnOpenChromeIntent");
  const toastEl = $("toast");

  // ==================== HELPERS ====================
  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(config));
      localStorage.setItem(STORAGE_KEYS.CHATS, JSON.stringify(chats));
      localStorage.setItem(STORAGE_KEYS.ACTIVE_CHAT, activeChatId);
      localStorage.setItem(STORAGE_KEYS.FILES, JSON.stringify(files));
      localStorage.setItem(STORAGE_KEYS.ACTIVE_FILE, activeFile);
    } catch {
      showToast("พื้นที่จัดเก็บเบราว์เซอร์เต็ม ลองลบแชทเก่าบางห้อง");
    }
  }

  function uid(prefix = "id") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 3000);
  }

  function isMobile() {
    return window.matchMedia("(max-width: 860px)").matches;
  }

  function openSidebar() {
    if (isMobile()) body.classList.add("sidebar-open");
    else body.classList.remove("sidebar-collapsed");
  }

  function closeSidebar() {
    if (isMobile()) body.classList.remove("sidebar-open");
    else body.classList.add("sidebar-collapsed");
  }

  function switchSidebarTab(tab) {
    document.querySelectorAll(".sb-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.sbtab === tab);
    });
    $("sbPaneChats").classList.toggle("active", tab === "chats");
    $("sbPaneFiles").classList.toggle("active", tab === "files");
    $("sbPaneSettings").classList.toggle("active", tab === "settings");
  }

  function switchView(view) {
    document.querySelectorAll(".view-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === view);
    });
    $("viewChat").classList.toggle("active", view === "chat");
    $("viewEditor").classList.toggle("active", view === "editor");
    $("viewPreview").classList.toggle("active", view === "preview");
    if (view === "preview") runPreview();
    if (view === "editor") loadEditorFile(activeFile);
  }

  // ==================== CHROME PWA INSTALL & SHORTCUT ====================
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
    });
  }

  function isStandalone() {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true
    );
  }

  function updateInstallButton() {
    if (isStandalone()) {
      btnInstallShortcut.textContent = "✓ ติดตั้งเป็นแอปบนหน้าจอแล้ว";
    } else if (deferredPrompt) {
      btnInstallShortcut.textContent = "⚡ ติดตั้ง & สร้างทางลัดทันที";
    } else {
      btnInstallShortcut.textContent = "⚡ ติดตั้ง & สร้างทางลัด Chrome";
    }
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    updateInstallButton();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installModal.classList.remove("open");
    updateInstallButton();
    showToast("สร้างทางลัดแอป Antigravity ลงหน้าจอเรียบร้อย!");
  });

  btnInstallShortcut.addEventListener("click", async () => {
    if (isStandalone()) {
      showToast("คุณกำลังเปิดใช้งานจากไอคอนแอปบนหน้าจออยู่แล้ว!");
      return;
    }
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const res = await deferredPrompt.userChoice;
      if (res && res.outcome === "accepted") {
        showToast("กำลังติดตั้งแอป Antigravity ลงหน้าจอ...");
      }
      deferredPrompt = null;
      updateInstallButton();
    } else {
      installModal.classList.add("open");
    }
  });

  btnCloseInstallModal.addEventListener("click", () => installModal.classList.remove("open"));
  installModal.addEventListener("click", (e) => {
    if (e.target === installModal) installModal.classList.remove("open");
  });

  btnOpenChromeIntent.addEventListener("click", () => {
    const clean = window.location.href.replace(/^https?:\/\//, "");
    if (/Android/i.test(navigator.userAgent)) {
      window.location.href = `intent://${clean}#Intent;scheme=https;package=com.android.chrome;end`;
    } else {
      navigator.clipboard?.writeText(window.location.href);
      showToast("คัดลอกลิงก์แล้ว วางเปิดใน Chrome ได้เลย");
    }
  });

  // ==================== SETTINGS ====================
  function syncSettingsUi() {
    cfgProvider.value = config.provider;
    cfgModel.value = config.model;
    cfgBaseUrl.value = config.baseUrl;
    cfgApiKey.value = config.apiKey;
    cfgSystem.value = config.systemPrompt || DEFAULT_SYSTEM_PROMPT;
    cfgBaseUrlWrap.style.display = config.provider === "gemini" ? "none" : "flex";

    const ready = Boolean(config.apiKey.trim()) || config.provider === "ollama";
    sbKeyDot.classList.toggle("ok", ready);
    const prov = PROVIDER_DEFAULTS[config.provider]?.label || config.provider;
    sbKeyStatus.textContent = ready ? `${prov} · พร้อมใช้งาน` : "ยังไม่ได้ใส่ API Key";
    btnModelPill.textContent = ready ? `${prov}: ${config.model}` : "⚙ ใส่ API Key (ฟรี)";
  }

  cfgProvider.addEventListener("change", () => {
    const p = cfgProvider.value;
    const def = PROVIDER_DEFAULTS[p];
    if (def) {
      cfgModel.value = def.model;
      cfgBaseUrl.value = def.baseUrl;
    }
    cfgBaseUrlWrap.style.display = p === "gemini" ? "none" : "flex";
  });

  btnSaveSettings.addEventListener("click", () => {
    config.provider = cfgProvider.value;
    config.model = cfgModel.value.trim() || PROVIDER_DEFAULTS[config.provider].model;
    config.baseUrl = cfgBaseUrl.value.trim() || PROVIDER_DEFAULTS[config.provider].baseUrl;
    config.apiKey = cfgApiKey.value.trim();
    config.systemPrompt = cfgSystem.value.trim() || DEFAULT_SYSTEM_PROMPT;
    saveState();
    syncSettingsUi();
    showToast("บันทึกการตั้งค่า AI เรียบร้อย!");
    if (isMobile()) closeSidebar();
  });

  btnModelPill.addEventListener("click", () => {
    openSidebar();
    switchSidebarTab("settings");
  });

  // ==================== CONVERSATIONS ====================
  function ensureActiveChat() {
    if (!chats.length) {
      createNewChat(false);
    } else if (!chats.find((c) => c.id === activeChatId)) {
      activeChatId = chats[0].id;
    }
  }

  function getActiveChat() {
    ensureActiveChat();
    return chats.find((c) => c.id === activeChatId);
  }

  function createNewChat(switchToChat = true) {
    const c = {
      id: uid("chat"),
      title: "แชทใหม่",
      createdAt: Date.now(),
      messages: [],
    };
    chats.unshift(c);
    activeChatId = c.id;
    saveState();
    renderChatList();
    renderMessages();
    if (switchToChat) {
      switchView("chat");
      if (isMobile()) closeSidebar();
      promptInput.focus();
    }
  }

  function deleteChat(id) {
    chats = chats.filter((c) => c.id !== id);
    if (activeChatId === id) activeChatId = chats[0]?.id || "";
    ensureActiveChat();
    saveState();
    renderChatList();
    renderMessages();
  }

  function renderChatList() {
    chatList.innerHTML = "";
    chats.forEach((c) => {
      const row = document.createElement("div");
      row.className = "list-item" + (c.id === activeChatId ? " active" : "");
      row.innerHTML = `<span class="list-item-title">💬 ${escHtml(c.title)}</span>`;
      const actions = document.createElement("div");
      actions.className = "item-actions";
      const del = document.createElement("button");
      del.className = "mini-btn";
      del.textContent = "🗑";
      del.title = "ลบแชท";
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteChat(c.id);
      });
      actions.appendChild(del);
      row.appendChild(actions);
      row.addEventListener("click", () => {
        activeChatId = c.id;
        saveState();
        renderChatList();
        renderMessages();
        switchView("chat");
        if (isMobile()) closeSidebar();
      });
      chatList.appendChild(row);
    });
  }

  // ==================== MARKDOWN + INTERACTIVE CODE CARDS ====================
  function renderMarkdown(mdText) {
    const src = String(mdText || "");
    const fenceRe = /```([a-zA-Z0-9_.\-/]*)\n([\s\S]*?)```/g;
    let last = 0;
    let html = "";
    let m;
    const codeBlocks = [];

    while ((m = fenceRe.exec(src)) !== null) {
      if (m.index > last) {
        html += renderProse(src.slice(last, m.index));
      }
      const lang = (m[1] || "text").trim();
      const code = m[2].replace(/\n$/, "");
      const idx = codeBlocks.length;
      codeBlocks.push({ lang, code });
      const canRun = /^(html|htm|svg)$/i.test(lang) || code.trim().startsWith("<!DOCTYPE") || code.trim().startsWith("<html");
      html += `
        <div class="code-card" data-code-idx="${idx}">
          <div class="code-card-head">
            <span>${escHtml(lang || "code")}</span>
            <div class="code-card-btns">
              ${canRun ? `<button class="code-card-btn run" data-act="run" data-idx="${idx}" type="button">▶ รันพรีวิว</button>` : ""}
              <button class="code-card-btn" data-act="save" data-idx="${idx}" type="button">💾 เซฟลงไฟล์</button>
              <button class="code-card-btn" data-act="copy" data-idx="${idx}" type="button">📋 คัดลอก</button>
            </div>
          </div>
          <pre><code>${escHtml(code)}</code></pre>
        </div>`;
      last = fenceRe.lastIndex;
    }

    if (last < src.length) {
      html += renderProse(src.slice(last));
    }

    const wrap = document.createElement("div");
    wrap.innerHTML = html || "<p>...</p>";
    wrap.querySelectorAll(".code-card-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const block = codeBlocks[Number(btn.dataset.idx)];
        if (!block) return;
        const act = btn.dataset.act;
        if (act === "copy") {
          navigator.clipboard?.writeText(block.code);
          showToast("คัดลอกโค้ดแล้ว!");
        } else if (act === "save") {
          const extMap = { html: "index.html", css: "styles.css", javascript: "app.js", js: "app.js", lua: "script.luau", luau: "script.luau", python: "main.py", py: "main.py", json: "data.json" };
          const suggested = extMap[block.lang.toLowerCase()] || `snippet_${Date.now().toString(36)}.txt`;
          const name = prompt("บันทึกเป็นชื่อไฟล์ใน Workspace:", suggested);
          if (name && name.trim()) {
            files[name.trim()] = block.code;
            activeFile = name.trim();
            saveState();
            renderFileList();
            showToast(`บันทึก ${activeFile} ลง Workspace แล้ว!`);
          }
        } else if (act === "run") {
          files["index.html"] = block.code;
          activeFile = "index.html";
          saveState();
          renderFileList();
          switchView("preview");
          showToast("รันพรีวิวสดแล้ว!");
        }
      });
    });
    return wrap;
  }

  function renderProse(text) {
    const lines = text.split("\n");
    let out = "";
    let inUl = false;
    for (let raw of lines) {
      const line = raw.trimEnd();
      if (!line.trim()) {
        if (inUl) { out += "</ul>"; inUl = false; }
        continue;
      }
      if (/^#{1,3}\s+/.test(line)) {
        if (inUl) { out += "</ul>"; inUl = false; }
        out += `<h3>${formatInline(line.replace(/^#{1,3}\s+/, ""))}</h3>`;
      } else if (/^[-*•]\s+/.test(line)) {
        if (!inUl) { out += "<ul>"; inUl = true; }
        out += `<li>${formatInline(line.replace(/^[-*•]\s+/, ""))}</li>`;
      } else {
        if (inUl) { out += "</ul>"; inUl = false; }
        out += `<p>${formatInline(line)}</p>`;
      }
    }
    if (inUl) out += "</ul>";
    return out;
  }

  function formatInline(s) {
    let safe = escHtml(s);
    safe = safe.replace(/`([^`]+)`/g, '<code class="inline">$1</code>');
    safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    safe = safe.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    return safe;
  }

  function renderMessages() {
    const chat = getActiveChat();
    chatContainer.innerHTML = "";
    if (!chat.messages.length) {
      const w = document.createElement("div");
      w.className = "welcome";
      w.innerHTML = `
        <img src="./icons/icon-512.png" alt="Antigravity" />
        <h1>Antigravity Web Studio</h1>
        <p>แอปเว็บ AI &amp; Coding IDE ตัวเต็มบน Chrome — แชท AI, จัดการไฟล์, เขียนโค้ด และรันพรีวิวสดในที่เดียว</p>
        <div class="quick-grid">
          <div class="quick-card" data-q="สร้างเว็บเกมอวกาศ HTML/CSS/JS ในไฟล์เดียวที่เล่นได้บนมือถือและคอม พร้อมปุ่มเริ่มเกมและคะแนน">
            <strong>🚀 สร้างเกม HTML + รันพรีวิวสด</strong>
            <span>สั่ง AI เขียนโค้ดแล้วกด ▶ รันพรีวิวได้ทันที</span>
          </div>
          <div class="quick-card" data-q="ช่วยเขียนสคริปต์ Luau สำหรับ Roblox ระบบ Speed + Jump GUI ที่สวยและสะอาด">
            <strong>🎮 เขียนสคริปต์ Roblox Luau</strong>
            <span>สร้างโค้ดพร้อมบันทึกเป็นไฟล์ .luau</span>
          </div>
          <div class="quick-card" data-q="__OPEN_SETTINGS__">
            <strong>🔑 ตั้งค่า AI ฟรี (Gemini / Groq)</strong>
            <span>วางคีย์ฟรีจาก Google AI Studio ใช้ได้ทันที</span>
          </div>
          <div class="quick-card" data-q="__INSTALL_PWA__">
            <strong>⚡ ติดตั้ง &amp; สร้างทางลัด Chrome</strong>
            <span>สร้างไอคอนแอปเต็มหน้าจอบนมือถือ/คอม</span>
          </div>
        </div>`;
      w.querySelectorAll(".quick-card").forEach((card) => {
        card.addEventListener("click", () => {
          const q = card.dataset.q;
          if (q === "__OPEN_SETTINGS__") {
            openSidebar();
            switchSidebarTab("settings");
          } else if (q === "__INSTALL_PWA__") {
            btnInstallShortcut.click();
          } else {
            promptInput.value = q;
            sendPrompt();
          }
        });
      });
      chatContainer.appendChild(w);
      return;
    }

    chat.messages.forEach((m) => appendMessageNode(m));
    chatScroll.scrollTop = chatScroll.scrollHeight;
  }

  function appendMessageNode(msg) {
    const el = document.createElement("div");
    el.className = `msg ${msg.role}`;
    el.dataset.msgId = msg.id;

    const meta = document.createElement("div");
    meta.className = "msg-meta";
    meta.textContent = msg.role === "user" ? "คุณ" : `Antigravity (${msg.model || config.model})`;
    el.appendChild(meta);

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";
    if (msg.role === "user") {
      bubble.textContent = msg.content;
    } else {
      bubble.appendChild(renderMarkdown(msg.content));
    }
    el.appendChild(bubble);
    chatContainer.appendChild(el);
    return bubble;
  }

  // ==================== STREAMING AI ENGINE ====================
  async function sendPrompt() {
    if (isGenerating) {
      abortController?.abort();
      return;
    }
    const rawText = promptInput.value.trim();
    if (!rawText && !pendingAttachments.length) return;

    if (!config.apiKey.trim() && config.provider !== "ollama") {
      showToast("กรุณาใส่ API Key (เช่น Gemini ฟรี) ในช่องตั้งค่าด้านข้างก่อนครับ");
      openSidebar();
      switchSidebarTab("settings");
      cfgApiKey.focus();
      return;
    }

    const chat = getActiveChat();
    let fullUserText = rawText;
    const imageParts = [];

    for (const att of pendingAttachments) {
      if (att.isImage) {
        imageParts.push(att);
        fullUserText += `\n[แนบรูปภาพ: ${att.name}]`;
      } else {
        fullUserText += `\n\n--- ไฟล์แนบ: ${att.name} ---\n\`\`\`\n${att.text.slice(0, 24000)}\n\`\`\``;
      }
    }

    const userMsg = {
      id: uid("u"),
      role: "user",
      content: fullUserText.trim(),
      images: imageParts.map((i) => ({ mimeType: i.mimeType, base64: i.dataUrl.split(",")[1] || "" })),
    };
    chat.messages.push(userMsg);
    if (chat.messages.length === 1) {
      chat.title = rawText.slice(0, 32) || pendingAttachments[0]?.name || "แชทใหม่";
    }

    promptInput.value = "";
    promptInput.style.height = "auto";
    pendingAttachments = [];
    renderAttachChips();

    const assistantMsg = {
      id: uid("a"),
      role: "assistant",
      model: config.model,
      content: "",
    };
    chat.messages.push(assistantMsg);
    saveState();
    renderChatList();
    renderMessages();

    const bubble = chatContainer.querySelector(`[data-msg-id="${assistantMsg.id}"] .msg-bubble`);
    if (bubble) bubble.textContent = "กำลังคิด...";

    isGenerating = true;
    btnSend.textContent = "⏹ หยุด";
    btnSend.classList.remove("btn-primary");
    btnSend.classList.add("btn-danger");
    abortController = new AbortController();

    try {
      const onChunk = (delta) => {
        assistantMsg.content += delta;
        if (bubble) {
          bubble.innerHTML = "";
          bubble.appendChild(renderMarkdown(assistantMsg.content));
        }
        chatScroll.scrollTop = chatScroll.scrollHeight;
      };

      if (config.provider === "gemini") {
        await streamGemini(chat.messages.slice(0, -1), onChunk, abortController.signal);
      } else {
        await streamOpenAICompat(chat.messages.slice(0, -1), onChunk, abortController.signal);
      }

      if (!assistantMsg.content.trim()) {
        assistantMsg.content = "(ไม่ได้รับข้อความตอบกลับจากโมเดล)";
        if (bubble) bubble.textContent = assistantMsg.content;
      }
    } catch (err) {
      if (err.name === "AbortError") {
        assistantMsg.content += "\n\n_(หยุดการสร้างข้อความแล้ว)_";
      } else {
        assistantMsg.content = `❌ เกิดข้อผิดพลาดในการเชื่อมต่อ AI:\n\`${err.message}\`\n\nตรวจสอบ API Key, ชื่อโมเดล หรือการเชื่อมต่ออินเทอร์เน็ตในช่องตั้งค่าด้านข้าง`;
      }
      if (bubble) {
        bubble.innerHTML = "";
        bubble.appendChild(renderMarkdown(assistantMsg.content));
      }
    } finally {
      isGenerating = false;
      abortController = null;
      btnSend.textContent = "ส่ง";
      btnSend.classList.remove("btn-danger");
      btnSend.classList.add("btn-primary");
      saveState();
    }
  }

  async function streamGemini(history, onChunk, signal) {
    const base = (config.baseUrl || PROVIDER_DEFAULTS.gemini.baseUrl).replace(/\/$/, "");
    const url = `${base}/models/${encodeURIComponent(config.model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(config.apiKey)}`;
    const contents = history.map((m) => {
      const parts = [{ text: m.content }];
      if (Array.isArray(m.images)) {
        for (const img of m.images) {
          if (img.base64) {
            parts.push({ inlineData: { mimeType: img.mimeType || "image/png", data: img.base64 } });
          }
        }
      }
      return { role: m.role === "assistant" ? "model" : "user", parts };
    });

    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: config.systemPrompt || DEFAULT_SYSTEM_PROMPT }] },
        contents,
      }),
    });

    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => "");
      throw new Error(`HTTP ${resp.status}: ${errTxt.slice(0, 260)}`);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr || jsonStr === "[DONE]") continue;
        try {
          const obj = JSON.parse(jsonStr);
          const parts = obj?.candidates?.[0]?.content?.parts || [];
          for (const p of parts) {
            if (p.text) onChunk(p.text);
          }
        } catch {
          // ignore partial SSE chunk
        }
      }
    }
  }

  async function streamOpenAICompat(history, onChunk, signal) {
    const url = config.baseUrl || PROVIDER_DEFAULTS[config.provider]?.baseUrl;
    const messages = [
      { role: "system", content: config.systemPrompt || DEFAULT_SYSTEM_PROMPT },
      ...history.map((m) => {
        if (m.role === "user" && Array.isArray(m.images) && m.images.length) {
          return {
            role: "user",
            content: [
              { type: "text", text: m.content },
              ...m.images.map((img) => ({
                type: "image_url",
                image_url: { url: `data:${img.mimeType || "image/png"};base64,${img.base64}` },
              })),
            ],
          };
        }
        return { role: m.role, content: m.content };
      }),
    ];

    const headers = { "Content-Type": "application/json" };
    if (config.apiKey.trim()) headers.Authorization = `Bearer ${config.apiKey.trim()}`;
    if (config.provider === "openrouter") {
      headers["HTTP-Referer"] = window.location.origin;
      headers["X-Title"] = "Antigravity Web Studio";
    }

    const resp = await fetch(url, {
      method: "POST",
      headers,
      signal,
      body: JSON.stringify({ model: config.model, messages, stream: true }),
    });

    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => "");
      throw new Error(`HTTP ${resp.status}: ${errTxt.slice(0, 260)}`);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const obj = JSON.parse(payload);
          const delta = obj?.choices?.[0]?.delta?.content;
          if (delta) onChunk(delta);
        } catch {
          // ignore partial chunk
        }
      }
    }
  }

  // ==================== ATTACHMENTS ====================
  function renderAttachChips() {
    attachRow.innerHTML = "";
    pendingAttachments.forEach((att, i) => {
      const chip = document.createElement("span");
      chip.className = "attach-chip";
      chip.innerHTML = `<span>${att.isImage ? "🖼" : "📄"} ${escHtml(att.name)}</span>`;
      const x = document.createElement("button");
      x.textContent = "×";
      x.addEventListener("click", () => {
        pendingAttachments.splice(i, 1);
        renderAttachChips();
      });
      chip.appendChild(x);
      attachRow.appendChild(chip);
    });
  }

  btnAttach.addEventListener("click", () => chatAttachInput.click());
  chatAttachInput.addEventListener("change", async (e) => {
    for (const file of e.target.files || []) {
      if (file.type.startsWith("image/")) {
        const dataUrl = await new Promise((res) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result || ""));
          r.readAsDataURL(file);
        });
        pendingAttachments.push({ name: file.name, isImage: true, mimeType: file.type, dataUrl });
      } else {
        const text = await file.text();
        pendingAttachments.push({ name: file.name, isImage: false, text });
      }
    }
    chatAttachInput.value = "";
    renderAttachChips();
  });

  // ==================== FILES & CODE EDITOR ====================
  function renderFileList() {
    fileList.innerHTML = "";
    Object.keys(files)
      .sort((a, b) => a.localeCompare(b))
      .forEach((name) => {
        const row = document.createElement("div");
        row.className = "list-item" + (name === activeFile ? " active" : "");
        row.innerHTML = `<span class="list-item-title">📄 ${escHtml(name)}</span>`;

        const acts = document.createElement("div");
        acts.className = "item-actions";

        const sendBtn = document.createElement("button");
        sendBtn.className = "mini-btn";
        sendBtn.textContent = "📎";
        sendBtn.title = "แนบไฟล์เข้าแชท AI";
        sendBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          pendingAttachments.push({ name, isImage: false, text: files[name] });
          renderAttachChips();
          switchView("chat");
          if (isMobile()) closeSidebar();
          showToast(`แนบ ${name} เข้าแชทแล้ว`);
        });

        const delBtn = document.createElement("button");
        delBtn.className = "mini-btn";
        delBtn.textContent = "🗑";
        delBtn.title = "ลบไฟล์";
        delBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (Object.keys(files).length <= 1) {
            showToast("ต้องเหลืออย่างน้อย 1 ไฟล์ใน Workspace");
            return;
          }
          delete files[name];
          if (activeFile === name) activeFile = Object.keys(files)[0];
          saveState();
          renderFileList();
          loadEditorFile(activeFile);
        });

        acts.append(sendBtn, delBtn);
        row.appendChild(acts);
        row.addEventListener("click", () => {
          loadEditorFile(name);
          switchView("editor");
          if (isMobile()) closeSidebar();
        });
        fileList.appendChild(row);
      });
  }

  function loadEditorFile(name) {
    if (!files[name]) return;
    activeFile = name;
    editorFilename.textContent = name;
    codeEditor.value = files[name];
    saveState();
    renderFileList();
  }

  codeEditor.addEventListener("input", () => {
    files[activeFile] = codeEditor.value;
    saveState();
  });

  btnEditorSave.addEventListener("click", () => {
    files[activeFile] = codeEditor.value;
    saveState();
    showToast(`บันทึก ${activeFile} แล้ว`);
  });

  btnEditorRun.addEventListener("click", () => {
    files[activeFile] = codeEditor.value;
    saveState();
    switchView("preview");
  });

  btnEditorAskAi.addEventListener("click", () => {
    files[activeFile] = codeEditor.value;
    saveState();
    pendingAttachments.push({ name: activeFile, isImage: false, text: files[activeFile] });
    renderAttachChips();
    promptInput.value = `ช่วยตรวจสอบและปรับปรุงไฟล์ ${activeFile} นี้ให้หน่อย`;
    switchView("chat");
    promptInput.focus();
  });

  btnEditorDownload.addEventListener("click", () => {
    const blob = new Blob([files[activeFile] || ""], { type: "text/plain;charset=utf-8" });
    triggerDownload(blob, activeFile);
  });

  btnNewFile.addEventListener("click", () => {
    const name = prompt("ตั้งชื่อไฟล์ใหม่ (เช่น game.html, script.luau, notes.md):", "new_file.js");
    if (!name || !name.trim()) return;
    const clean = name.trim();
    if (!files[clean]) files[clean] = "";
    loadEditorFile(clean);
    switchView("editor");
    if (isMobile()) closeSidebar();
  });

  btnImportFile.addEventListener("click", () => fileImportInput.click());
  fileImportInput.addEventListener("change", async (e) => {
    let n = 0;
    for (const file of e.target.files || []) {
      files[file.name] = await file.text();
      activeFile = file.name;
      n++;
    }
    fileImportInput.value = "";
    if (n > 0) {
      saveState();
      renderFileList();
      loadEditorFile(activeFile);
      switchView("editor");
      showToast(`นำเข้า ${n} ไฟล์เข้า Workspace แล้ว`);
    }
  });

  // Zero-dependency Pure JS Uncompressed ZIP Generator
  function buildZipBlob(fileMap) {
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;
    const crcTable = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[i] = c >>> 0;
    }
    const crc32 = (bytes) => {
      let c = 0xffffffff;
      for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    };

    for (const [name, content] of Object.entries(fileMap)) {
      const nameBytes = enc.encode(name);
      const dataBytes = enc.encode(String(content));
      const crc = crc32(dataBytes);

      const lh = new ArrayBuffer(30 + nameBytes.length);
      const lv = new DataView(lh);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(8, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      new Uint8Array(lh, 30).set(nameBytes);

      parts.push(new Uint8Array(lh), dataBytes);

      const ch = new ArrayBuffer(46 + nameBytes.length);
      const cv = new DataView(ch);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      new Uint8Array(ch, 46).set(nameBytes);
      central.push(new Uint8Array(ch));

      offset += lh.byteLength + dataBytes.length;
    }

    const centralSize = central.reduce((s, a) => s + a.byteLength, 0);
    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, central.length, true);
    ev.setUint16(10, central.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    return new Blob([...parts, ...central, new Uint8Array(eocd)], { type: "application/zip" });
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  btnExportZip.addEventListener("click", () => {
    const blob = buildZipBlob(files);
    triggerDownload(blob, "antigravity-workspace.zip");
    showToast("ส่งออกโปรเจกต์เป็น .zip แล้ว!");
  });

  // ==================== LIVE PREVIEW SANDBOX ====================
  function buildPreviewHtml() {
    let html = files["index.html"] || `<!DOCTYPE html><html><body><pre>${escHtml(files[activeFile] || "")}</pre></body></html>`;

    // Inline local workspace CSS & JS references seamlessly
    html = html.replace(/<link[^>]+href=["'](?:\.\/)?([^"']+\.css)["'][^>]*>/gi, (m, fname) => {
      return files[fname] !== undefined ? `<style>\n${files[fname]}\n</style>` : m;
    });
    html = html.replace(/<script[^>]+src=["'](?:\.\/)?([^"']+\.js)["'][^>]*><\/script>/gi, (m, fname) => {
      return files[fname] !== undefined ? `<script>\n${files[fname]}\n</script>` : m;
    });

    const bridge = `<script>
      (function(){
        function send(level, args){
          try {
            parent.postMessage({ __agyLog: true, level: level, text: Array.from(args).map(function(a){ return typeof a === "object" ? JSON.stringify(a) : String(a); }).join(" ") }, "*");
          } catch(e){}
        }
        ["log","warn","error"].forEach(function(k){
          var orig = console[k];
          console[k] = function(){ send(k, arguments); return orig.apply(console, arguments); };
        });
        window.addEventListener("error", function(ev){ send("error", [ev.message + " (line " + ev.lineno + ")"]); });
      })();
    </script>`;

    return html.includes("<head>") ? html.replace("<head>", "<head>" + bridge) : bridge + html;
  }

  function runPreview() {
    consoleBody.innerHTML = "";
    previewFrame.srcdoc = buildPreviewHtml();
  }

  window.addEventListener("message", (ev) => {
    if (!ev.data || !ev.data.__agyLog) return;
    const div = document.createElement("div");
    div.className = `log-line ${ev.data.level || "log"}`;
    div.textContent = `[${ev.data.level}] ${ev.data.text}`;
    consoleBody.appendChild(div);
    consoleBody.scrollTop = consoleBody.scrollHeight;
  });

  btnPreviewReload.addEventListener("click", runPreview);
  btnPreviewMobile.addEventListener("click", () => {
    previewStage.classList.toggle("mobile-sim");
    btnPreviewMobile.textContent = previewStage.classList.contains("mobile-sim") ? "🖥 เต็มจอ" : "📱 โหมดมือถือ";
  });
  btnPreviewNewTab.addEventListener("click", () => {
    const blob = new Blob([buildPreviewHtml()], { type: "text/html;charset=utf-8" });
    window.open(URL.createObjectURL(blob), "_blank");
  });
  btnClearConsole.addEventListener("click", () => (consoleBody.innerHTML = ""));

  // ==================== EVENTS & INIT ====================
  btnOpenSidebar.addEventListener("click", () => {
    if (isMobile()) body.classList.toggle("sidebar-open");
    else body.classList.toggle("sidebar-collapsed");
  });
  btnCloseSidebar.addEventListener("click", closeSidebar);
  sidebarBackdrop.addEventListener("click", closeSidebar);
  btnNewChat.addEventListener("click", () => createNewChat(true));

  document.querySelectorAll(".sb-tab").forEach((b) => {
    b.addEventListener("click", () => switchSidebarTab(b.dataset.sbtab));
  });
  document.querySelectorAll(".view-btn").forEach((b) => {
    b.addEventListener("click", () => switchView(b.dataset.view));
  });

  btnSend.addEventListener("click", sendPrompt);
  promptInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !isMobile()) {
      e.preventDefault();
      sendPrompt();
    }
  });
  promptInput.addEventListener("input", () => {
    promptInput.style.height = "auto";
    promptInput.style.height = Math.min(promptInput.scrollHeight, 130) + "px";
  });

  // URL shortcut actions
  const qp = new URLSearchParams(window.location.search);
  ensureActiveChat();
  syncSettingsUi();
  renderChatList();
  renderMessages();
  renderFileList();
  loadEditorFile(activeFile);
  updateInstallButton();

  if (qp.get("action") === "new-chat") createNewChat(true);
  if (qp.get("view") === "editor") switchView("editor");
  if (qp.get("view") === "preview") switchView("preview");
  if (qp.get("panel") === "open") openSidebar();
})();
