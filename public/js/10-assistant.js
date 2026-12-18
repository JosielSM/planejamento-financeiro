const aiAssistant = document.querySelector("#aiAssistant");
const aiAssistantBackdrop = document.querySelector("#aiAssistantBackdrop");
const aiAssistantBubble = document.querySelector("#aiAssistantBubble");
const aiAssistantPanel = document.querySelector("#aiAssistantPanel");
const aiAssistantClose = document.querySelector("#aiAssistantClose");
const aiAssistantMessages = document.querySelector("#aiAssistantMessages");
const aiAssistantSuggestions = document.querySelectorAll("[data-assistant-suggestion]");
const aiAssistantStatus = document.querySelector("#aiAssistantStatus");
const aiAssistantForm = document.querySelector("#aiAssistantForm");
const aiAssistantInput = document.querySelector("#aiAssistantInput");
const aiAssistantMicrophone = document.querySelector("#aiAssistantMicrophone");
const aiAssistantSend = document.querySelector("#aiAssistantSend");

let assistantBusy = false;
let assistantRecognition = null;
let assistantNativeSpeech = null;
let assistantListening = false;
let assistantViewportBaseline = 0;

function assistantUsesTouchLayout() {
  return window.matchMedia?.("(hover: none) and (pointer: coarse)").matches || window.innerWidth <= 760;
}

function updateAssistantViewport() {
  if (!aiAssistant || aiAssistantPanel.hidden || !assistantUsesTouchLayout()) return;
  const viewport = window.visualViewport;
  const viewportHeight = viewport?.height || window.innerHeight;
  const viewportTop = viewport?.offsetTop || 0;
  const inputFocused = document.activeElement === aiAssistantInput;
  if (!inputFocused) assistantViewportBaseline = Math.max(assistantViewportBaseline, viewportHeight);
  const keyboardOpen = inputFocused && assistantViewportBaseline - viewportHeight > 120;
  aiAssistant.style.setProperty("--assistant-viewport-height", `${Math.round(viewportHeight)}px`);
  aiAssistant.style.setProperty("--assistant-viewport-top", `${Math.round(viewportTop)}px`);
  aiAssistant.classList.toggle("keyboard-open", keyboardOpen);
  requestAnimationFrame(() => {
    aiAssistantMessages.scrollTop = aiAssistantMessages.scrollHeight;
  });
}

function normalizeAssistantText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function assistantAmountFromText(text) {
  const match = String(text).match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i);
  if (!match) return 0;
  const raw = match[1];
  const normalized = raw.includes(",")
    ? raw.replaceAll(".", "").replace(",", ".")
    : /^\d{1,3}(?:\.\d{3})+$/.test(raw)
      ? raw.replaceAll(".", "")
      : raw;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
}

function inferAssistantCategory(type, text) {
  const normalized = normalizeAssistantText(text);
  const rules = type === "income"
    ? [
        ["Freelance", ["freelance", "bico"]],
        ["Venda", ["venda", "vendi"]],
        ["Trabalho", ["salario", "trabalho", "diaria", "pagamento"]],
        ["Extra", ["extra", "bonus", "premio"]],
      ]
    : [
        ["Aluguel", ["aluguel"]],
        ["Luz", ["luz", "energia"]],
        ["Agua", ["agua"]],
        ["Wifi", ["wifi", "internet"]],
        ["Mercado", ["mercado", "supermercado", "feira"]],
        ["Comida", ["comida", "almoco", "jantar", "lanche", "restaurante"]],
        ["Transporte", ["transporte", "uber", "onibus", "gasolina", "combustivel"]],
        ["Saude", ["saude", "remedio", "farmacia", "medico"]],
        ["Lazer", ["lazer", "cinema", "festa", "jogo"]],
      ];
  return rules.find(([, keywords]) => keywords.some((keyword) => normalized.includes(keyword)))?.[0]
    || (type === "income" ? "Outro ganho" : "Outro gasto");
}

function inferAssistantDescription(text, type) {
  const withoutAmount = String(text)
    .replace(/(?:r\$\s*)?\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|(?:r\$\s*)?\d+(?:[.,]\d{1,2})?/i, " ")
    .replace(/\b(reais?|hoje|ontem|amanha|agora|por|no valor de|valor de)\b/gi, " ")
    .replace(/\b(gastei|paguei|comprei|registre|registrar|adicione|adicionar|despesa|gasto|recebi|ganhei|entrada|ganho)\b/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/^\s*(com|de|da|do|em|no|na)\s+/i, "")
    .trim();
  if (withoutAmount.length >= 2) return withoutAmount.slice(0, 120);
  return type === "income" ? "Ganho registrado pelo assistente" : "Despesa registrada pelo assistente";
}

function inferGoalName(text) {
  const match = String(text).match(/meta(?:\s+(?:chamada|para|de))?\s+(.+?)(?=\s+(?:no valor de|no valor|de|por)\s+(?:r\$\s*)?\d|$)/i);
  return String(match?.[1] || "").replace(/[.,!?]+$/, "").trim().slice(0, 80);
}

function localAssistantInterpret(message) {
  const text = normalizeAssistantText(message);
  const amount = assistantAmountFromText(message);

  if (/\b(resumo|balanco|saldo|quanto).*(hoje|dia)\b|\b(gastos?|ganhos?).*hoje\b/.test(text)) {
    return { intent: "summary_today", reply: "Vou calcular o resumo de hoje." };
  }
  if (/\b(resumo|balanco|saldo|quanto).*(mes|mensal)\b|\b(gastos?|ganhos?).*(mes|mensal)\b/.test(text)) {
    return { intent: "summary_month", reply: "Vou calcular o resumo do mês selecionado." };
  }
  if (/\b(abrir|va para|ir para|mostrar)\b/.test(text)) {
    const tab = text.includes("meta") ? "metas"
      : text.includes("registro") || text.includes("historico") ? "registros"
        : text.includes("destino") || text.includes("grafico") ? "destino"
          : text.includes("ganho") || text.includes("despesa") || text.includes("novo") ? "novo"
            : "inicio";
    return { intent: "navigate", tab, reply: "Abrindo a tela solicitada." };
  }
  if (/meta diaria|meta do dia/.test(text)) {
    return amount > 0
      ? { intent: "set_daily_goal", amount, reply: "Vou preparar a nova meta diária." }
      : { intent: "unknown", reply: "Qual é o valor da meta diária?" };
  }
  if (/\b(deposit|guardar|guardei|reserve|reservar)\b/.test(text) && /\bmeta\b/.test(text)) {
    return amount > 0
      ? { intent: "deposit_goal", amount, goalName: inferGoalName(message), reply: "Vou preparar o depósito na meta." }
      : { intent: "unknown", reply: "Informe o valor e o nome da meta para o depósito." };
  }
  if (/\b(crie|criar|nova|adicionar|adicione)\b.*\bmeta\b|\bmeta\b.*\b(?:de|no valor|por)\b.*\d/.test(text)) {
    const goalName = inferGoalName(message);
    return amount > 0 && goalName
      ? { intent: "create_goal", goalName, targetAmount: amount, reply: "Vou preparar a nova meta." }
      : { intent: "unknown", reply: "Diga o nome e o valor da meta. Exemplo: crie uma meta Viagem de 3 mil reais." };
  }

  const expense = /\b(gastei|paguei|comprei|despesa|gasto)\b/.test(text);
  const income = /\b(recebi|ganhei|salario|entrada|ganho|vendi)\b/.test(text);
  if ((expense || income) && amount > 0) {
    const transactionType = expense ? "expense" : "income";
    return {
      intent: "create_transaction",
      transactionType,
      amount,
      description: inferAssistantDescription(message, transactionType),
      category: inferAssistantCategory(transactionType, message),
      frequency: /\bmensal|todo mes|fix[ao]\b/.test(text) ? "monthly" : /\bdiari[ao]|todo dia\b/.test(text) ? "daily" : "occasional",
      date: todayISO(),
      note: "Registrado pelo assistente financeiro",
      reply: "Vou preparar esse registro.",
    };
  }

  return {
    intent: "unknown",
    reply: navigator.onLine
      ? "Não consegui entender. Tente dizer: gastei 35 reais no almoço hoje."
      : "Estou sem conexão e não entendi o comando. Tente informar o tipo, o valor e a descrição.",
  };
}

function addAssistantMessage(text, kind = "assistant") {
  const item = document.createElement("div");
  item.className = `ai-message ${kind}`;
  const content = document.createElement("span");
  content.textContent = String(text || "");
  item.append(content);
  aiAssistantMessages.append(item);
  aiAssistantMessages.scrollTop = aiAssistantMessages.scrollHeight;
}

function setAssistantPanelOpen(open) {
  aiAssistantPanel.hidden = !open;
  aiAssistantBackdrop.hidden = !open;
  document.body.classList.toggle("assistant-open", open);
  aiAssistantBubble.setAttribute("aria-expanded", String(open));
  aiAssistantBubble.setAttribute("aria-label", open ? "Fechar assistente financeiro" : "Abrir assistente financeiro");
  if (open) {
    assistantViewportBaseline = window.visualViewport?.height || window.innerHeight;
    refreshIcons();
    updateAssistantViewport();
    if (!assistantUsesTouchLayout()) setTimeout(() => aiAssistantInput.focus(), 60);
  } else if (assistantListening) {
    if (assistantNativeSpeech) assistantNativeSpeech.forceStop?.({ timeout: 800 }).catch(() => {});
    else assistantRecognition?.stop();
  }
  if (!open) {
    aiAssistantInput.blur();
    aiAssistant.classList.remove("keyboard-open");
    aiAssistant.style.removeProperty("--assistant-viewport-height");
    aiAssistant.style.removeProperty("--assistant-viewport-top");
  }
}

function setAssistantListening(listening) {
  assistantListening = listening;
  aiAssistantMicrophone.classList.toggle("listening", listening);
  aiAssistantMicrophone.setAttribute("aria-label", listening ? "Parar gravação" : "Falar comando");
  if (listening) {
    aiAssistantStatus.textContent = "Ouvindo... fale seu comando";
    aiAssistantStatus.hidden = false;
  } else if (!assistantBusy) {
    aiAssistantStatus.hidden = true;
  }
}

function setAssistantBusy(busy, status = "") {
  assistantBusy = busy;
  aiAssistantInput.disabled = busy;
  aiAssistantSend.disabled = busy;
  aiAssistantMicrophone.disabled = busy;
  aiAssistantStatus.textContent = status;
  aiAssistantStatus.hidden = !busy || !status;
}

function assistantCategory(type, suggestion) {
  const available = [
    ...categories[type],
    ...customCategories.filter((item) => item.type === type).map((item) => item.name),
  ];
  const normalizedSuggestion = normalizeAssistantText(suggestion);
  return available.find((item) => normalizeAssistantText(item) === normalizedSuggestion)
    || available.find((item) => normalizedSuggestion.includes(normalizeAssistantText(item)))
    || inferAssistantCategory(type, suggestion);
}

function findAssistantGoal(name) {
  const normalizedName = normalizeAssistantText(name);
  const activeGoals = savingsGoals.filter((goal) => !goal.completedAt);
  if (!normalizedName && activeGoals.length === 1) return activeGoals[0];
  return activeGoals.find((goal) => normalizeAssistantText(goal.name) === normalizedName)
    || activeGoals.find((goal) => normalizeAssistantText(goal.name).includes(normalizedName) || normalizedName.includes(normalizeAssistantText(goal.name)));
}

async function confirmAssistantAction(action) {
  if (action.intent === "create_transaction") {
    const type = action.transactionType === "expense" ? "expense" : action.transactionType === "income" ? "income" : "";
    const amount = Number(action.amount || 0);
    const description = String(action.description || "").trim();
    if (!type || amount <= 0 || !description) {
      addAssistantMessage("Faltou informar se é ganho ou despesa, o valor e a descrição.", "error");
      return;
    }
    const category = assistantCategory(type, action.category || description);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(action.date || "") ? action.date : todayISO();
    const accepted = await askConfirmation({
      title: type === "income" ? "Confirmar ganho" : "Confirmar despesa",
      message: `${type === "income" ? "Registrar ganho" : "Registrar despesa"} de ${money(amount)} em “${description}”, categoria ${category}, na data ${date.split("-").reverse().join("/")}?`,
      confirmLabel: "Confirmar registro",
      tone: "info",
    });
    if (!accepted) {
      addAssistantMessage("Tudo bem, o registro foi cancelado.");
      return;
    }
    await createTransaction({
      id: crypto.randomUUID(),
      type,
      description: description.slice(0, 120),
      amount,
      date,
      category,
      frequency: ["daily", "monthly", "occasional"].includes(action.frequency) ? action.frequency : "occasional",
      note: String(action.note || "Registrado pelo assistente financeiro").slice(0, 180),
      createdAt: new Date().toISOString(),
    });
    const message = `${type === "income" ? "Ganho" : "Despesa"} de ${money(amount)} registrado com sucesso.`;
    addAssistantMessage(message);
    showToast(message, "success");
    return;
  }

  if (action.intent === "create_goal") {
    const name = String(action.goalName || "").trim();
    const targetAmount = Number(action.targetAmount || action.amount || 0);
    if (!name || targetAmount <= 0) {
      addAssistantMessage("Informe o nome e o valor total da meta.", "error");
      return;
    }
    const accepted = await askConfirmation({
      title: "Confirmar nova meta",
      message: `Criar a meta “${name}” no valor de ${money(targetAmount)}?`,
      confirmLabel: "Criar meta",
      tone: "info",
    });
    if (!accepted) {
      addAssistantMessage("Tudo bem, a criação da meta foi cancelada.");
      return;
    }
    const saved = await createSavingsGoal({
      id: crypto.randomUUID(),
      name: name.slice(0, 80),
      targetAmount,
      savedAmount: 0,
      note: "Criada pelo assistente financeiro",
      deposits: [],
    });
    const message = saved ? `Meta “${name}” criada com sucesso.` : "Não foi possível criar a meta agora.";
    addAssistantMessage(message, saved ? "assistant" : "error");
    showToast(message, saved ? "success" : "error");
    return;
  }

  if (action.intent === "deposit_goal") {
    const amount = Number(action.amount || 0);
    const goal = findAssistantGoal(action.goalName);
    if (!goal || amount <= 0) {
      const goalNames = savingsGoals.filter((item) => !item.completedAt).map((item) => item.name).join(", ");
      addAssistantMessage(goalNames ? `Não encontrei essa meta. Metas ativas: ${goalNames}.` : "Você ainda não tem uma meta ativa.", "error");
      return;
    }
    const accepted = await askConfirmation({
      title: "Confirmar depósito",
      message: `Adicionar ${money(amount)} à meta “${goal.name}”?`,
      confirmLabel: "Adicionar depósito",
      tone: "info",
    });
    if (!accepted) {
      addAssistantMessage("Tudo bem, o depósito foi cancelado.");
      return;
    }
    const saved = await addSavingsDeposit(goal.id, amount);
    const message = saved ? `${money(amount)} adicionado à meta “${goal.name}”.` : "Não foi possível adicionar o depósito agora.";
    addAssistantMessage(message, saved ? "assistant" : "error");
    showToast(message, saved ? "success" : "error");
    return;
  }

  if (action.intent === "set_daily_goal") {
    const amount = Number(action.amount || 0);
    if (amount <= 0) {
      addAssistantMessage("Informe um valor maior que zero para a meta diária.", "error");
      return;
    }
    const accepted = await askConfirmation({
      title: "Confirmar meta diária",
      message: `Definir a meta diária de ganhos como ${money(amount)}?`,
      confirmLabel: "Salvar meta diária",
      tone: "info",
    });
    if (!accepted) {
      addAssistantMessage("Tudo bem, a alteração foi cancelada.");
      return;
    }
    const saved = await saveSetting("dailyGoal", amount);
    render();
    const message = saved ? `Meta diária definida em ${money(amount)}.` : "A meta foi salva no dispositivo e será sincronizada depois.";
    addAssistantMessage(message);
    showToast(message, saved ? "success" : "info");
    return;
  }

  if (action.intent === "summary_today") {
    const income = getTodayIncome();
    const expense = getTodayExpense();
    addAssistantMessage(`Hoje você registrou ${money(income)} em ganhos e ${money(expense)} em despesas. Saldo do dia: ${money(income - expense)}.`);
    return;
  }

  if (action.intent === "summary_month") {
    const monthItems = getMonthTransactions();
    const income = monthItems.filter((item) => item.type === "income").reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const expense = monthItems.filter((item) => item.type === "expense").reduce((sum, item) => sum + Number(item.amount || 0), 0);
    addAssistantMessage(`Em ${monthName(monthFilter.value)}, há ${money(income)} em ganhos e ${money(expense)} em despesas. Resultado do mês: ${money(income - expense)}.`);
    return;
  }

  if (action.intent === "navigate" && ["inicio", "novo", "metas", "destino", "registros"].includes(action.tab)) {
    setActiveTab(action.tab);
    addAssistantMessage(action.reply || "Tela aberta.");
    return;
  }

  addAssistantMessage(action.reply || "Não consegui entender. Diga, por exemplo: gastei 35 reais no almoço hoje.", "error");
}

async function interpretAssistantCommand(message) {
  if (!navigator.onLine) return localAssistantInterpret(message);
  try {
    const result = await api.request("/api/assistant/interpret", {
      method: "POST",
      body: JSON.stringify({
        message,
        today: todayISO(),
        goals: savingsGoals.filter((goal) => !goal.completedAt).map((goal) => ({ name: goal.name })),
      }),
    });
    return result.action;
  } catch {
    return localAssistantInterpret(message);
  }
}

async function submitAssistantCommand(message) {
  const command = String(message || "").trim();
  if (!command || assistantBusy) return;
  addAssistantMessage(command, "user");
  aiAssistantInput.value = "";
  setAssistantBusy(true, navigator.onLine ? "Interpretando seu pedido..." : "Interpretando no modo offline...");
  try {
    const action = await interpretAssistantCommand(command);
    await confirmAssistantAction(action);
  } catch {
    addAssistantMessage("Não consegui concluir esse pedido. Tente novamente em instantes.", "error");
  } finally {
    setAssistantBusy(false);
    if (!assistantUsesTouchLayout()) aiAssistantInput.focus();
  }
}

function setupAssistantVoice() {
  assistantNativeSpeech = isNativeRuntime() ? window.Capacitor?.Plugins?.SpeechRecognition || null : null;
  if (assistantNativeSpeech) {
    assistantNativeSpeech.addListener?.("listeningState", (event) => {
      if (event.status === "started" || event.state === "started") setAssistantListening(true);
      if (event.status === "stopped" || event.state === "stopped") setAssistantListening(false);
    }).catch(() => {});

    aiAssistantMicrophone.addEventListener("click", async () => {
      if (assistantListening) {
        await assistantNativeSpeech.forceStop?.({ timeout: 800 }).catch(() => assistantNativeSpeech.stop());
        setAssistantListening(false);
        return;
      }
      try {
        const permission = await assistantNativeSpeech.requestPermissions();
        if (permission.speechRecognition !== "granted") {
          showToast("Autorize o uso do microfone para falar com o assistente.", "warning", 4800);
          return;
        }
        const availability = await assistantNativeSpeech.available();
        if (!availability.available) {
          showToast("O reconhecimento de voz não está disponível neste aparelho. Você ainda pode digitar o comando.", "info", 4800);
          return;
        }
        setAssistantListening(true);
        const result = await assistantNativeSpeech.start({
          language: "pt-BR",
          maxResults: 1,
          prompt: "Fale seu comando financeiro",
          popup: true,
          partialResults: false,
          contextualStrings: ["ganho", "despesa", "gasto", "meta", "depósito", "salário", "mercado"],
        });
        const transcript = result.matches?.[0]?.trim();
        if (transcript) {
          aiAssistantInput.value = transcript;
          await submitAssistantCommand(transcript);
        } else {
          showToast("Não consegui ouvir. Tente novamente ou digite o comando.", "info", 4200);
        }
      } catch (error) {
        if (!/cancel|aborted|no.?speech/i.test(String(error?.message || error || ""))) {
          showToast("Não consegui usar o microfone. Tente novamente ou digite o comando.", "info", 4200);
        }
      } finally {
        setAssistantListening(false);
      }
    });
    return;
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    aiAssistantMicrophone.addEventListener("click", () => {
      showToast("O reconhecimento de voz não está disponível neste navegador. Você ainda pode digitar o comando.", "info", 4800);
      aiAssistantInput.focus();
    });
    return;
  }

  assistantRecognition = new SpeechRecognition();
  assistantRecognition.lang = "pt-BR";
  assistantRecognition.continuous = false;
  assistantRecognition.interimResults = false;
  assistantRecognition.maxAlternatives = 1;

  assistantRecognition.addEventListener("start", () => {
    setAssistantListening(true);
  });

  assistantRecognition.addEventListener("result", (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript?.trim();
    if (!transcript) return;
    aiAssistantInput.value = transcript;
    setTimeout(() => submitAssistantCommand(transcript), 80);
  });

  assistantRecognition.addEventListener("error", (event) => {
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      showToast("Autorize o uso do microfone para falar com o assistente.", "warning", 4800);
    } else if (event.error !== "no-speech" && event.error !== "aborted") {
      showToast("Não consegui ouvir. Tente novamente ou digite o comando.", "info", 4200);
    }
  });

  assistantRecognition.addEventListener("end", () => {
    setAssistantListening(false);
  });

  aiAssistantMicrophone.addEventListener("click", () => {
    if (assistantListening) {
      assistantRecognition.stop();
      return;
    }
    try {
      assistantRecognition.start();
    } catch {
      showToast("O microfone já está sendo iniciado.", "info", 2200);
    }
  });
}

if (aiAssistant) {
  aiAssistantBubble.addEventListener("click", () => setAssistantPanelOpen(aiAssistantPanel.hidden));
  aiAssistantBackdrop.addEventListener("click", () => setAssistantPanelOpen(false));
  aiAssistantClose.addEventListener("click", () => setAssistantPanelOpen(false));
  aiAssistantForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submitAssistantCommand(aiAssistantInput.value);
  });
  aiAssistantSuggestions.forEach((button) => {
    button.addEventListener("click", () => submitAssistantCommand(button.dataset.assistantSuggestion));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !aiAssistantPanel.hidden) setAssistantPanelOpen(false);
  });
  aiAssistantInput.addEventListener("focus", () => setTimeout(updateAssistantViewport, 80));
  aiAssistantInput.addEventListener("blur", () => setTimeout(updateAssistantViewport, 160));
  window.visualViewport?.addEventListener("resize", updateAssistantViewport);
  window.visualViewport?.addEventListener("scroll", updateAssistantViewport);
  window.addEventListener("orientationchange", () => setTimeout(() => {
    assistantViewportBaseline = window.visualViewport?.height || window.innerHeight;
    updateAssistantViewport();
  }, 180));
  setupAssistantVoice();
}
