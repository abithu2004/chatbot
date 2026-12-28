(() => {
  "use strict";

  const STORAGE_KEY = "nova_personal_details_state_v1";
  const THEME_KEY = "nova_personal_details_theme_v1";
  const TYPING_DELAY_MS = 480;

  const INTEREST_OPTIONS = [
    "Technology",
    "Design",
    "Music",
    "Travel",
    "Fitness",
    "Gaming",
    "Reading",
    "Cooking",
  ];

  const STEPS = [
    {
      key: "fullName",
      label: "Full Name",
      optional: false,
      inputType: "text",
      placeholder: "e.g., Alex Morgan",
      prompt: () => "Hi! I'm Nova, your onboarding assistant. First up, what is your full name?",
      validate: (raw) => {
        const value = raw.trim().replace(/\s+/g, " ");
        if (value.length < 2) {
          return { ok: false, error: "Please enter at least 2 characters for your full name." };
        }
        if (!/^[\p{L}][\p{L}\s'.-]{1,79}$/u.test(value)) {
          return { ok: false, error: "Please enter a valid name using letters, spaces, hyphens, or apostrophes." };
        }
        return { ok: true, value };
      },
    },
    {
      key: "email",
      label: "Email Address",
      optional: false,
      inputType: "email",
      placeholder: "e.g., alex@example.com",
      prompt: (answers) => {
        const firstName = answers.fullName ? answers.fullName.split(" ")[0] : "there";
        return `Nice to meet you, ${firstName}! What is your email address?`;
      },
      validate: (raw) => {
        const value = raw.trim().toLowerCase();
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
        if (!emailRegex.test(value)) {
          return { ok: false, error: "That doesn't look like a valid email address (example: name@domain.com)." };
        }
        return { ok: true, value };
      },
    },
    {
      key: "phone",
      label: "Phone Number",
      optional: true,
      inputType: "tel",
      placeholder: "e.g., +1 555 234 5678 (or click Skip)",
      prompt: () => "What is your phone number? This one is optional — feel free to skip it.",
      validate: (raw) => {
        const value = raw.trim();
        if (!value || value.toLowerCase() === "skip") {
          return { ok: true, value: "Skipped", skipped: true };
        }
        if (!/^[+\d()\s.-]+$/.test(value)) {
          return { ok: false, error: "Phone numbers can only contain digits, spaces, +, -, and parentheses." };
        }
        const digits = value.replace(/\D/g, "");
        if (digits.length < 7 || digits.length > 15) {
          return { ok: false, error: "Please enter a valid phone number with 7 to 15 digits, or click Skip." };
        }
        return { ok: true, value };
      },
    },
    {
      key: "ageOrDob",
      label: "Age / Date of Birth",
      optional: false,
      inputType: "text",
      placeholder: "e.g., 26 or 1999-04-15",
      prompt: () => "How old are you, or what is your date of birth? (You can enter an age like 26 or a date like YYYY-MM-DD.)",
      validate: validateAgeOrDob,
    },
    {
      key: "location",
      label: "City / Location",
      optional: false,
      inputType: "text",
      placeholder: "e.g., Bengaluru, India",
      prompt: () => "Which city or location are you based in?",
      validate: (raw) => {
        const value = raw.trim().replace(/\s+/g, " ");
        if (value.length < 2) {
          return { ok: false, error: "Please enter your city or location (at least 2 characters)." };
        }
        return { ok: true, value };
      },
    },
    {
      key: "interests",
      label: "Interests",
      optional: true,
      inputType: "text",
      placeholder: "Pick chips above or type comma-separated interests",
      prompt: () => "Last question! What are some of your interests? Tap any topics below, type your own, or skip.",
      validate: (raw) => {
        const value = raw.trim();
        if (!value || value.toLowerCase() === "skip") {
          return { ok: true, value: "Skipped", skipped: true };
        }
        const items = value
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
        if (items.length === 0) {
          return { ok: true, value: "Skipped", skipped: true };
        }
        const unique = Array.from(new Set(items));
        return { ok: true, value: unique.join(", ") };
      },
    },
  ];

  const dom = {
    root: document.documentElement,
    chatMessages: document.getElementById("chatMessages"),
    quickReplies: document.getElementById("quickReplies"),
    chatForm: document.getElementById("chatForm"),
    userInput: document.getElementById("userInput"),
    sendBtn: document.getElementById("sendBtn"),
    backBtn: document.getElementById("backBtn"),
    themeBtn: document.getElementById("themeBtn"),
    restartBtn: document.getElementById("restartBtn"),
    progressLabel: document.getElementById("progressLabel"),
    progressPercent: document.getElementById("progressPercent"),
    progressTrack: document.getElementById("progressTrack"),
    progressFill: document.getElementById("progressFill"),
    composerHint: document.getElementById("composerHint"),
  };

  let state = createInitialState();
  let isBotTyping = false;
  let selectedInterests = new Set();

  function createInitialState() {
    return {
      stepIndex: 0,
      completed: false,
      saved: false,
      answers: {},
      messages: [],
    };
  }

  function validateAgeOrDob(raw) {
    const trimmed = raw.trim();
    if (/^\d{1,3}$/.test(trimmed)) {
      const age = Number(trimmed);
      if (age < 13 || age > 120) {
        return { ok: false, error: "Please enter an age between 13 and 120, or provide a date of birth." };
      }
      return { ok: true, value: `${age} years old` };
    }

    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    const slashMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
    let year;
    let month;
    let day;

    if (isoMatch) {
      year = Number(isoMatch[1]);
      month = Number(isoMatch[2]);
      day = Number(isoMatch[3]);
    } else if (slashMatch) {
      day = Number(slashMatch[1]);
      month = Number(slashMatch[2]);
      year = Number(slashMatch[3]);
      if (month > 12 && day <= 12) {
        [day, month] = [month, day];
      }
    } else {
      return {
        ok: false,
        error: "Please enter a numeric age (e.g. 26) or a date like YYYY-MM-DD or DD/MM/YYYY.",
      };
    }

    const dob = new Date(year, month - 1, day);
    const isValidDate =
      dob.getFullYear() === year &&
      dob.getMonth() === month - 1 &&
      dob.getDate() === day;

    if (!isValidDate) {
      return { ok: false, error: "That calendar date does not exist. Please check the day and month." };
    }

    const today = new Date();
    let age = today.getFullYear() - year;
    const monthDiff = today.getMonth() - (month - 1);
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < day)) {
      age -= 1;
    }

    if (age < 13 || age > 120) {
      return { ok: false, error: "Date of birth must correspond to an age between 13 and 120." };
    }

    const paddedMonth = String(month).padStart(2, "0");
    const paddedDay = String(day).padStart(2, "0");
    return { ok: true, value: `${year}-${paddedMonth}-${paddedDay} (${age} yrs)` };
  }

  function formatTimestamp(isoString) {
    const date = isoString ? new Date(isoString) : new Date();
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors cleanly.
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        !Array.isArray(parsed.messages) ||
        typeof parsed.stepIndex !== "number" ||
        parsed.stepIndex < 0 ||
        parsed.stepIndex > STEPS.length ||
        (!parsed.completed && parsed.stepIndex >= STEPS.length)
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function applyTheme(theme) {
    const resolved = theme === "dark" ? "dark" : "light";
    dom.root.setAttribute("data-theme", resolved);
    try {
      localStorage.setItem(THEME_KEY, resolved);
    } catch {
      // Ignore storage errors.
    }
  }

  function initTheme() {
    let savedTheme = null;
    try {
      savedTheme = localStorage.getItem(THEME_KEY);
    } catch {
      savedTheme = null;
    }
    if (savedTheme) {
      applyTheme(savedTheme);
      return;
    }
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(prefersDark ? "dark" : "light");
  }

  function scrollToBottom() {
    dom.chatMessages.scrollTop = dom.chatMessages.scrollHeight;
  }

  function updateProgressAndControls() {
    const total = STEPS.length;
    const completedCount = state.completed ? total : Math.min(state.stepIndex, total);
    const percent = Math.round((completedCount / total) * 100);

    dom.progressLabel.textContent = state.completed
      ? "All details collected"
      : `Step ${state.stepIndex + 1} of ${total}: ${STEPS[state.stepIndex].label}`;
    dom.progressPercent.textContent = `${percent}%`;
    dom.progressFill.style.width = `${percent}%`;
    dom.progressTrack.setAttribute("aria-valuenow", String(percent));

    dom.backBtn.disabled = isBotTyping || (state.stepIndex === 0 && !state.completed);

    const disableInput = isBotTyping || state.completed;
    dom.userInput.disabled = disableInput;
    dom.sendBtn.disabled = disableInput;

    if (state.completed) {
      dom.userInput.placeholder = "Review or edit your summary above";
      dom.composerHint.textContent = "You can edit any detail in the summary card, export JSON, or start over.";
    } else {
      const currentStep = STEPS[state.stepIndex];
      dom.userInput.type = currentStep.inputType;
      dom.userInput.placeholder = currentStep.placeholder;
      dom.composerHint.textContent = state.stepIndex > 0
        ? "Tip: Type 'back' or use the arrow above to revise your previous answer."
        : "Your details stay locally in your browser.";
    }
  }

  function renderQuickReplies() {
    dom.quickReplies.innerHTML = "";
    if (isBotTyping || state.completed) {
      dom.quickReplies.hidden = true;
      return;
    }

    const currentStep = STEPS[state.stepIndex];
    const buttons = [];

    if (currentStep.key === "interests") {
      INTEREST_OPTIONS.forEach((interest) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chip-btn";
        if (selectedInterests.has(interest)) {
          btn.classList.add("selected");
        }
        btn.textContent = interest;
        btn.addEventListener("click", () => {
          if (selectedInterests.has(interest)) {
            selectedInterests.delete(interest);
          } else {
            selectedInterests.add(interest);
          }
          renderQuickReplies();
        });
        buttons.push(btn);
      });

      if (selectedInterests.size > 0) {
        const confirmBtn = document.createElement("button");
        confirmBtn.type = "button";
        confirmBtn.className = "chip-btn chip-primary";
        confirmBtn.textContent = `Use Selected (${selectedInterests.size})`;
        confirmBtn.addEventListener("click", () => {
          const typed = dom.userInput.value.trim();
          const combined = [...selectedInterests];
          if (typed) {
            combined.push(typed);
          }
          dom.userInput.value = "";
          handleUserAnswer(combined.join(", "));
        });
        buttons.push(confirmBtn);
      }
    }

    if (currentStep.optional) {
      const skipBtn = document.createElement("button");
      skipBtn.type = "button";
      skipBtn.className = "chip-btn chip-ghost";
      skipBtn.textContent = "Skip";
      skipBtn.addEventListener("click", () => {
        selectedInterests.clear();
        dom.userInput.value = "";
        handleUserAnswer("Skip");
      });
      buttons.push(skipBtn);
    }

    if (buttons.length === 0) {
      dom.quickReplies.hidden = true;
      return;
    }

    buttons.forEach((btn) => dom.quickReplies.appendChild(btn));
    dom.quickReplies.hidden = false;
  }

  function createMessageElement(message) {
    const row = document.createElement("div");
    row.className = `message-row ${message.sender}`;
    if (message.isError) {
      row.classList.add("is-error");
    }

    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = message.text;
    row.appendChild(bubble);

    const meta = document.createElement("div");
    meta.className = "message-meta";

    const timeSpan = document.createElement("span");
    timeSpan.textContent = formatTimestamp(message.timestamp);
    meta.appendChild(timeSpan);

    if (message.sender === "user" && typeof message.stepIndex === "number" && !state.completed) {
      const editLink = document.createElement("button");
      editLink.type = "button";
      editLink.className = "inline-edit-link";
      editLink.textContent = "Edit";
      editLink.addEventListener("click", () => jumpToStep(message.stepIndex));
      meta.appendChild(editLink);
    }

    row.appendChild(meta);
    return row;
  }

  function createSummaryCardElement() {
    const row = document.createElement("div");
    row.className = "message-row bot summary-row";

    const card = document.createElement("div");
    card.className = "summary-card";

    const header = document.createElement("div");
    header.className = "summary-header";

    const title = document.createElement("h2");
    title.className = "summary-title";
    title.textContent = "Personal Details Summary";

    const badge = document.createElement("span");
    badge.className = `summary-badge${state.saved ? " saved" : ""}`;
    badge.textContent = state.saved ? "Saved" : "Review";

    header.append(title, badge);
    card.appendChild(header);

    const list = document.createElement("div");
    list.className = "summary-list";

    STEPS.forEach((step) => {
      const item = document.createElement("div");
      item.className = "summary-item";

      const textBlock = document.createElement("div");
      textBlock.className = "summary-item-text";

      const label = document.createElement("span");
      label.className = "summary-label";
      label.textContent = step.label;

      const rawValue = state.answers[step.key] || "Skipped";
      const value = document.createElement("span");
      value.className = `summary-value${rawValue === "Skipped" ? " skipped" : ""}`;
      value.textContent = rawValue;

      textBlock.append(label, value);

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "summary-edit-btn";
      editBtn.textContent = "Edit";

      editBtn.addEventListener("click", () => {
        if (item.querySelector(".summary-inline-editor")) return;
        editBtn.hidden = true;

        const editor = document.createElement("div");
        editor.className = "summary-inline-editor";

        const input = document.createElement("input");
        input.type = step.inputType;
        input.className = "summary-inline-input";
        input.value = rawValue === "Skipped" ? "" : rawValue;
        input.placeholder = step.placeholder;

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "summary-inline-save";
        saveBtn.textContent = "Save";

        const errorText = document.createElement("p");
        errorText.className = "summary-inline-error";
        errorText.hidden = true;

        const commitEdit = () => {
          const result = step.validate(input.value);
          if (!result.ok) {
            errorText.textContent = result.error;
            errorText.hidden = false;
            input.focus();
            return;
          }
          state.answers[step.key] = result.value;
          state.saved = false;
          saveState();
          renderConversation();
        };

        saveBtn.addEventListener("click", commitEdit);
        input.addEventListener("keydown", (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commitEdit();
          } else if (event.key === "Escape") {
            renderConversation();
          }
        });

        editor.append(input, saveBtn);
        textBlock.append(editor, errorText);
        input.focus();
      });

      item.append(textBlock, editBtn);
      list.appendChild(item);
    });

    card.appendChild(list);

    const actions = document.createElement("div");
    actions.className = "summary-actions";

    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "action-btn primary";
    confirmBtn.textContent = state.saved ? "Saved Locally" : "Confirm & Save";
    confirmBtn.addEventListener("click", () => {
      state.saved = true;
      pushMessage("bot", "Your personal details have been confirmed and saved locally.");
      saveState();
      renderConversation();
    });

    const exportBtn = document.createElement("button");
    exportBtn.type = "button";
    exportBtn.className = "action-btn";
    exportBtn.textContent = "Export JSON";
    exportBtn.addEventListener("click", exportAnswersAsJson);

    const startOverBtn = document.createElement("button");
    startOverBtn.type = "button";
    startOverBtn.className = "action-btn";
    startOverBtn.textContent = "Start Over";
    startOverBtn.addEventListener("click", restartConversation);

    actions.append(confirmBtn, exportBtn, startOverBtn);
    card.appendChild(actions);

    row.appendChild(card);
    return row;
  }

  function renderConversation() {
    dom.chatMessages.innerHTML = "";
    state.messages.forEach((msg) => {
      dom.chatMessages.appendChild(createMessageElement(msg));
    });

    if (state.completed) {
      dom.chatMessages.appendChild(createSummaryCardElement());
    }

    updateProgressAndControls();
    renderQuickReplies();
    scrollToBottom();
  }

  function pushMessage(sender, text, extra = {}) {
    state.messages.push({
      sender,
      text,
      timestamp: new Date().toISOString(),
      ...extra,
    });
  }

  function showTypingIndicator() {
    const row = document.createElement("div");
    row.className = "message-row bot";
    row.id = "typingIndicatorRow";

    const bubble = document.createElement("div");
    bubble.className = "bubble typing-bubble";
    bubble.setAttribute("aria-label", "Nova is typing");

    for (let i = 0; i < 3; i += 1) {
      const dot = document.createElement("span");
      dot.className = "typing-dot";
      bubble.appendChild(dot);
    }

    row.appendChild(bubble);
    dom.chatMessages.appendChild(row);
    scrollToBottom();
  }

  function removeTypingIndicator() {
    const existing = document.getElementById("typingIndicatorRow");
    if (existing) {
      existing.remove();
    }
  }

  function sendBotReplyWithDelay(text, extra = {}, onDone) {
    isBotTyping = true;
    updateProgressAndControls();
    renderQuickReplies();
    showTypingIndicator();

    window.setTimeout(() => {
      removeTypingIndicator();
      isBotTyping = false;
      pushMessage("bot", text, extra);
      saveState();
      renderConversation();
      if (typeof onDone === "function") {
        onDone();
      }
      if (!state.completed) {
        dom.userInput.focus();
      }
    }, TYPING_DELAY_MS);
  }

  function askCurrentStep() {
    const currentStep = STEPS[state.stepIndex];
    selectedInterests.clear();
    sendBotReplyWithDelay(currentStep.prompt(state.answers));
  }

  function jumpToStep(targetIndex) {
    if (isBotTyping || targetIndex < 0 || targetIndex >= STEPS.length) return;

    state.completed = false;
    state.saved = false;
    state.stepIndex = targetIndex;

    for (let i = targetIndex; i < STEPS.length; i += 1) {
      delete state.answers[STEPS[i].key];
    }

    selectedInterests.clear();
    pushMessage("bot", `Sure — let's update your ${STEPS[targetIndex].label.toLowerCase()}.`);
    saveState();
    renderConversation();
    askCurrentStep();
  }

  function handleBack() {
    if (isBotTyping) return;
    if (state.completed) {
      jumpToStep(STEPS.length - 1);
      return;
    }
    if (state.stepIndex > 0) {
      jumpToStep(state.stepIndex - 1);
    }
  }

  function handleUserAnswer(rawInput) {
    if (isBotTyping || state.completed) return;

    const trimmed = rawInput.trim();
    const currentStep = STEPS[state.stepIndex];

    if (!trimmed && currentStep.key !== "interests") {
      return;
    }

    if (trimmed.toLowerCase() === "back") {
      if (state.stepIndex > 0) {
        handleBack();
      } else {
        pushMessage("bot", "You're already on the first question!", { isError: true });
        saveState();
        renderConversation();
      }
      return;
    }

    if (trimmed.toLowerCase() === "restart") {
      restartConversation();
      return;
    }

    const displayUserText = trimmed || "Skip";
    pushMessage("user", displayUserText, { stepIndex: state.stepIndex });
    renderConversation();

    const validation = currentStep.validate(displayUserText);
    if (!validation.ok) {
      sendBotReplyWithDelay(validation.error, { isError: true });
      return;
    }

    state.answers[currentStep.key] = validation.value;
    selectedInterests.clear();
    state.stepIndex += 1;

    if (state.stepIndex >= STEPS.length) {
      state.completed = true;
      sendBotReplyWithDelay(
        "All done! Please review your personal details below. You can edit any field, save locally, or export as JSON."
      );
      return;
    }

    askCurrentStep();
  }

  function exportAnswersAsJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile: {
        fullName: state.answers.fullName || null,
        email: state.answers.email || null,
        phone: state.answers.phone === "Skipped" ? null : state.answers.phone || null,
        ageOrDob: state.answers.ageOrDob || null,
        location: state.answers.location || null,
        interests:
          state.answers.interests && state.answers.interests !== "Skipped"
            ? state.answers.interests.split(",").map((s) => s.trim()).filter(Boolean)
            : [],
      },
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "personal-details.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function restartConversation() {
    if (isBotTyping) return;
    state = createInitialState();
    selectedInterests.clear();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
    dom.userInput.value = "";
    renderConversation();
    askCurrentStep();
  }

  function bindEvents() {
    dom.chatForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const raw = dom.userInput.value;

      if (STEPS[state.stepIndex]?.key === "interests" && selectedInterests.size > 0) {
        const combined = [...selectedInterests];
        if (raw.trim()) {
          combined.push(raw.trim());
        }
        dom.userInput.value = "";
        handleUserAnswer(combined.join(", "));
        return;
      }

      if (!raw.trim()) return;
      dom.userInput.value = "";
      handleUserAnswer(raw);
    });

    dom.backBtn.addEventListener("click", handleBack);
    dom.restartBtn.addEventListener("click", restartConversation);
    dom.themeBtn.addEventListener("click", () => {
      const current = dom.root.getAttribute("data-theme");
      applyTheme(current === "dark" ? "light" : "dark");
    });
  }

  function init() {
    initTheme();
    bindEvents();

    const restored = loadState();
    if (restored && restored.messages.length > 0) {
      state = restored;
      renderConversation();
      if (!state.completed) {
        dom.userInput.focus();
      }
      return;
    }

    renderConversation();
    askCurrentStep();
  }

  init();
})();
