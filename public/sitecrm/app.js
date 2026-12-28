const nichePresets = {
  pizzaria: {
    chip: "✓ Pedido Qualificado · IA Vendedora",
    aiFallback: "Perfeito! Já anotei aqui 🍕 Posso confirmar o sabor, tamanho e endereço de entrega para fechar seu pedido?",
    conversations: {
      ana: {
        name: "Ana Silva",
        avatar: "/sitecrm/assets/avatar-ana.jpg",
        preview: "Vocês fazem entregas hoje?",
        incoming: "Olá! Vocês fazem entrega no Centro? Qual o valor da pizza Calabresa Grande?",
        outgoing: "Olá, Ana! 🍕 Entregamos sim! Calabresa Grande (8 fatias) sai R$ 49,90 + entrega R$ 5,00 (40 min). Quer borda recheada ou bebida?",
      },
      carlos: {
        name: "Carlos Mendes",
        avatar: "/sitecrm/assets/avatar-carlos.jpg",
        preview: "Tem combo com refrigerante?",
        incoming: "Boa noite! Vocês têm combo de 2 pizzas + Coca 2L?",
        outgoing: "Boa noite, Carlos! Temos sim: 2 Pizzas Grandes + Coca-Cola 2L por R$ 99,90. Quais sabores você prefere?",
      },
      mariana: {
        name: "Mariana Costa",
        avatar: "/sitecrm/assets/avatar-mariana.jpg",
        preview: "Aceitam PIX na entrega?",
        incoming: "Vocês aceitam PIX ou cartão na entrega?",
        outgoing: "Aceitamos PIX, cartão de crédito/débito na maquininha e dinheiro com troco! Qual seu endereço?",
      },
      rafael: {
        name: "Rafael Lima",
        avatar: "/sitecrm/assets/avatar-rafael.jpg",
        preview: "Qual o horário de funcionamento?",
        incoming: "Até que horas vocês ficam abertos hoje?",
        outgoing: "Hoje atendemos até às 23h30! Pode fazer seu pedido agora que já colocamos no forno 🔥",
      },
    },
  },
  clinica: {
    chip: "✓ Paciente Qualificado · Agenda",
    aiFallback: "Claro! 🩺 Me informe seu nome e se prefere consulta particular ou convênio para eu verificar o melhor horário.",
    conversations: {
      ana: {
        name: "Ana Silva",
        avatar: "/sitecrm/assets/avatar-ana.jpg",
        preview: "Tem horário com dermatologista?",
        incoming: "Olá! Vocês têm horário disponível com dermatologista essa semana?",
        outgoing: "Olá, Ana! 🩺 Temos vagas na quinta às 14h30 e sexta às 10h00. Você prefere particular (R$ 250) ou convênio?",
      },
      carlos: {
        name: "Carlos Mendes",
        avatar: "/sitecrm/assets/avatar-carlos.jpg",
        preview: "Aceitam Unimed?",
        incoming: "Vocês atendem pelo plano Unimed para clínica geral?",
        outgoing: "Sim, Carlos! Atendemos Unimed, Bradesco Saúde e SulAmérica. Quer que eu reserve um horário para você?",
      },
      mariana: {
        name: "Mariana Costa",
        avatar: "/sitecrm/assets/avatar-mariana.jpg",
        preview: "Qual o endereço da clínica?",
        incoming: "Onde fica o consultório e tem estacionamento?",
        outgoing: "Ficamos na Av. Central, 1000 — Centro Empresarial, com estacionamento conveniado no local!",
      },
      rafael: {
        name: "Rafael Lima",
        avatar: "/sitecrm/assets/avatar-rafael.jpg",
        preview: "Preciso remarcar minha consulta",
        incoming: "Oi, preciso remarcar minha consulta de amanhã para a semana que vem.",
        outgoing: "Sem problema, Rafael! Já deixei sua solicitação priorizada e transferi para nossa recepção confirmar a nova data.",
      },
    },
  },
  loja: {
    chip: "✓ Lead Quente · Catálogo",
    aiFallback: "Temos opções lindas disponíveis! 👗 Me diga seu tamanho e cor favorita que já separo para você.",
    conversations: {
      ana: {
        name: "Ana Silva",
        avatar: "/sitecrm/assets/avatar-ana.jpg",
        preview: "Tem o vestido midi no tamanho M?",
        incoming: "Oi! O Vestido Midi Floral ainda tem disponível no tamanho M?",
        outgoing: "Oi, Ana! ✨ Temos 2 unidades no M disponíveis agora (R$ 149,90). No PIX tem 5% OFF! Quer que eu reserve?",
      },
      carlos: {
        name: "Carlos Mendes",
        avatar: "/sitecrm/assets/avatar-carlos.jpg",
        preview: "Qual o prazo de entrega?",
        incoming: "Vocês enviam para outro estado? Qual o prazo?",
        outgoing: "Enviamos para todo o Brasil via Sedex e PAC! Acima de R$ 250 o frete é grátis. Qual seu CEP?",
      },
      mariana: {
        name: "Mariana Costa",
        avatar: "/sitecrm/assets/avatar-mariana.jpg",
        preview: "Parcelam no cartão sem juros?",
        incoming: "Em quantas vezes vocês parcelam no cartão?",
        outgoing: "Parcelamos em até 6x sem juros no cartão de crédito, ou 5% de desconto no PIX!",
      },
      rafael: {
        name: "Rafael Lima",
        avatar: "/sitecrm/assets/avatar-rafael.jpg",
        preview: "Posso retirar na loja física?",
        incoming: "Se eu comprar hoje consigo retirar na loja ainda hoje?",
        outgoing: "Consegue sim, Rafael! Assim que confirmar o pedido, deixamos separado para retirada em até 2 horas.",
      },
    },
  },
  servicos: {
    chip: "✓ Oportunidade B2B Qualificada",
    aiFallback: "Excelente! 💼 Me conte brevemente o objetivo da sua empresa que já preparo uma proposta sob medida.",
    conversations: {
      ana: {
        name: "Ana Silva",
        avatar: "/sitecrm/assets/avatar-ana.jpg",
        preview: "Quero um orçamento para minha empresa",
        incoming: "Olá! Preciso automatizar o atendimento da minha equipe no WhatsApp. Como funciona?",
        outgoing: "Olá, Ana! 💼 Conectamos seus números no CRM em 2 minutos e configuramos a IA 24h com distribuição para sua equipe. Quantos atendentes vocês têm?",
      },
      carlos: {
        name: "Carlos Mendes",
        avatar: "/sitecrm/assets/avatar-carlos.jpg",
        preview: "Vocês fazem implantação completa?",
        incoming: "Vocês ajudam a configurar tudo no início?",
        outgoing: "Sim, Carlos! Fazemos a implantação guiada, treinamos a IA com os dados da sua empresa e acompanhamos sua equipe.",
      },
      mariana: {
        name: "Mariana Costa",
        avatar: "/sitecrm/assets/avatar-mariana.jpg",
        preview: "Qual o prazo de entrega?",
        incoming: "Em quanto tempo conseguimos colocar para rodar?",
        outgoing: "Hoje mesmo! Em menos de 10 minutos você já conecta o WhatsApp e testa a IA ao vivo.",
      },
      rafael: {
        name: "Rafael Lima",
        avatar: "/sitecrm/assets/avatar-rafael.jpg",
        preview: "Quero agendar uma demonstração",
        incoming: "Posso agendar uma conversa rápida com um consultor?",
        outgoing: "Com certeza, Rafael! Prefere hoje à tarde ou amanhã de manhã? Já estou reservando na agenda.",
      },
    },
  },
};

let currentNiche = "pizzaria";
let currentChatId = "ana";

const prices = {
  monthly: { essencial: "79,80", profissional: "139,90", empresarial: "298,00" },
  yearly: { essencial: "63,84", profissional: "111,92", empresarial: "238,40" },
};

let currentPeriod = "monthly";
let selectedInterestPlan = "";
let directCheckoutMode = false;
let commercialWhatsappDigits = "5521981309575";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const ENTRADA_KEY = "novaes-entrada-vista";

function entradaJaVista() {
  try {
    return localStorage.getItem(ENTRADA_KEY) === "1";
  } catch {
    return false;
  }
}

function marcarEntradaVista() {
  try {
    localStorage.setItem(ENTRADA_KEY, "1");
  } catch {}
}

function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  $$(".modal-backdrop").forEach((item) => {
    if (item !== modal) {
      item.classList.remove("open");
      item.setAttribute("aria-hidden", "true");
    }
  });
  // Reset any previous feedback state when opening cleanly
  const errEl = modal.querySelector(".form-error");
  if (errEl) {
    errEl.textContent = "";
    errEl.hidden = true;
  }
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
  const first = modal.querySelector("input, button");
  if (first) first.focus();
}

function closeModals() {
  const entradaAberta = $("#modal-entrada")?.classList.contains("open");
  $$(".modal-backdrop").forEach((modal) => {
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
  });
  document.body.classList.remove("modal-open");
  if (entradaAberta) marcarEntradaVista();
}

function setMensagemAberta(aberta) {
  const copy = $("#mensagem-copy");
  const toggle = $("#mensagem-toggle");
  const card = copy?.closest(".mensagem-card");
  if (!copy || !toggle) return;
  copy.hidden = !aberta;
  toggle.setAttribute("aria-expanded", aberta ? "true" : "false");
  toggle.textContent = aberta ? "Recolher mensagem" : "Abrir mensagem";
  card?.classList.toggle("is-open", aberta);
  if (!aberta) {
    $("#mensagem")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function setConversation(id) {
  const preset = nichePresets[currentNiche] || nichePresets.pizzaria;
  const data = preset.conversations[id];
  if (!data) return;
  currentChatId = id;
  $$(".thread").forEach((btn) => btn.classList.toggle("active", btn.dataset.chat === id));
  $("#chat-name").textContent = data.name;
  const avatar = $("#chat-avatar");
  if (avatar) avatar.src = data.avatar;
  $("#msg-in").textContent = data.incoming;
  $("#msg-out").textContent = data.outgoing;
  const chip = $(".lead-chip");
  if (chip) chip.textContent = preset.chip;
}

function setNiche(nicheKey) {
  const preset = nichePresets[nicheKey];
  if (!preset) return;
  currentNiche = nicheKey;
  $$(".niche-pill").forEach((btn) => btn.classList.toggle("active", btn.dataset.niche === nicheKey));
  $$(".thread").forEach((btn) => {
    const id = btn.dataset.chat;
    const item = preset.conversations[id];
    if (!item) return;
    const previewSpan = btn.querySelector("span:nth-child(2) > span");
    if (previewSpan) previewSpan.textContent = item.preview;
  });
  setConversation("ana");
}

function setBilling(period) {
  currentPeriod = period === "yearly" ? "yearly" : "monthly";
  $$(".toggle button").forEach((btn) => btn.classList.toggle("active", btn.dataset.period === currentPeriod));
  $$("[data-price]").forEach((el) => {
    const key = el.dataset.price;
    if (prices[currentPeriod][key]) {
      el.textContent = prices[currentPeriod][key];
    }
  });
}

async function syncLiveMasterPlans() {
  try {
    const res = await fetch("/api/crm/public/plans", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();

    if (typeof data.commercialWhatsapp === "string") {
      const cleaned = data.commercialWhatsapp.replace(/\D/g, "");
      if (cleaned.length >= 10) commercialWhatsappDigits = cleaned;
    }

    if (Array.isArray(data.plans)) {
      const keyMap = {
        "crm-essential": "essencial",
        "crm-professional": "profissional",
        "crm-enterprise": "empresarial",
      };
      for (const plan of data.plans) {
        const key = keyMap[plan.id];
        if (!key) continue;
        if (plan.price) prices.monthly[key] = plan.price;
        if (plan.annualMonthlyPrice) prices.yearly[key] = plan.annualMonthlyPrice;

        const featEl = document.querySelector(`[data-features="${key}"]`);
        if (featEl && typeof plan.featuresCount === "number") {
          featEl.textContent = `${plan.featuresCount} recursos incluídos`;
        }
        const waEl = document.querySelector(`[data-wa="${key}"]`);
        if (waEl && typeof plan.maxWhatsappConnections === "number") {
          waEl.textContent =
            plan.maxWhatsappConnections === 1
              ? "1 WhatsApp conectado"
              : `${plan.maxWhatsappConnections} WhatsApps conectados`;
        }
        const opsEl = document.querySelector(`[data-ops="${key}"]`);
        if (opsEl && typeof plan.maxOperators === "number") {
          opsEl.textContent = `${plan.maxOperators} operadores (equipe)`;
        }
      }
      setBilling(currentPeriod);
    }
  } catch {
    // Keeps static fallback prices gracefully
  }
}

function showFormError(form, message) {
  const errEl = form.parentElement?.querySelector(".form-error");
  if (errEl) {
    errEl.textContent = message;
    errEl.hidden = false;
  }
}

function clearFormError(form) {
  const errEl = form.parentElement?.querySelector(".form-error");
  if (errEl) {
    errEl.textContent = "";
    errEl.hidden = true;
  }
}

function formatBrWhatsapp(raw) {
  const d = String(raw || "").replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function bindLiveForms() {
  // 1. REAL SELF-SERVICE 7-DAY TRIAL SIGNUP (2-STEP INTERACTIVE + DOUBLE PASSWORD)
  const signupForm = $("#form-trial-signup");
  if (signupForm) {
    const step1 = $("#signup-step-1");
    const step2 = $("#signup-step-2");
    const pill1 = $("#step-pill-1");
    const pill2 = $("#step-pill-2");
    const nextBtn = $("#signup-next-btn");
    const backBtn = $("#signup-back-btn");
    const phoneInput = $("#signup-phone");
    const passInput = $("#signup-pass");
    const passConfirmInput = $("#signup-pass-confirm");
    const strengthRow = $("#pass-strength-row");
    const strengthBar = $("#pass-strength-bar");
    const strengthLabel = $("#pass-strength-label");
    const matchHint = $("#pass-match-hint");

    function goToSignupStep(step) {
      clearFormError(signupForm);
      if (step === 1) {
        if (step1) step1.hidden = false;
        if (step2) step2.hidden = true;
        pill1?.classList.add("active");
        pill1?.classList.remove("done");
        pill2?.classList.remove("active", "done");
        $("#signup-store")?.focus();
      } else {
        if (step1) step1.hidden = true;
        if (step2) step2.hidden = false;
        pill1?.classList.remove("active");
        pill1?.classList.add("done");
        pill2?.classList.add("active");
        $("#signup-email")?.focus();
      }
    }

    function updatePasswordFeedback() {
      const p1 = passInput?.value || "";
      const p2 = passConfirmInput?.value || "";
      if (strengthRow && strengthBar && strengthLabel) {
        if (!p1) {
          strengthRow.hidden = true;
        } else {
          strengthRow.hidden = false;
          let score = 0;
          if (p1.length >= 8) score += 1;
          if (/[A-Z]/.test(p1) && /[a-z]/.test(p1)) score += 1;
          if (/\d/.test(p1)) score += 1;
          if (/[^A-Za-z0-9]/.test(p1) || p1.length >= 12) score += 1;
          if (score <= 1) {
            strengthBar.style.width = "30%";
            strengthBar.style.background = "#fb7185";
            strengthLabel.style.color = "#fb7185";
            strengthLabel.textContent = p1.length < 8 ? "Mínimo 8 caracteres" : "Senha fraca";
          } else if (score === 2) {
            strengthBar.style.width = "65%";
            strengthBar.style.background = "#facc15";
            strengthLabel.style.color = "#fde047";
            strengthLabel.textContent = "Senha boa";
          } else {
            strengthBar.style.width = "100%";
            strengthBar.style.background = "#4ade80";
            strengthLabel.style.color = "#4ade80";
            strengthLabel.textContent = "Senha forte";
          }
        }
      }
      if (matchHint) {
        if (!p2) {
          matchHint.hidden = true;
        } else if (p1 === p2 && p1.length >= 8) {
          matchHint.hidden = false;
          matchHint.className = "pass-match-hint ok";
          matchHint.textContent = "✓ As senhas conferem perfeitamente";
        } else {
          matchHint.hidden = false;
          matchHint.className = "pass-match-hint err";
          matchHint.textContent = p1 !== p2 ? "✗ As duas senhas não são iguais" : "✗ A senha precisa ter no mínimo 8 caracteres";
        }
      }
    }

    phoneInput?.addEventListener("input", () => {
      phoneInput.value = formatBrWhatsapp(phoneInput.value);
    });
    passInput?.addEventListener("input", updatePasswordFeedback);
    passConfirmInput?.addEventListener("input", updatePasswordFeedback);

    $$("[data-toggle-pass]", signupForm).forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = document.getElementById(btn.dataset.togglePass);
        if (!target) return;
        const showing = target.type === "text";
        target.type = showing ? "password" : "text";
        btn.textContent = showing ? "👁️" : "🙈";
      });
    });

    nextBtn?.addEventListener("click", () => {
      const storeVal = ($("#signup-store")?.value || "").trim();
      const nameVal = ($("#signup-name")?.value || "").trim();
      const phoneDigits = ($("#signup-phone")?.value || "").replace(/\D/g, "");
      if (storeVal.length < 2) {
        showFormError(signupForm, "Informe o nome da sua empresa ou loja para continuar.");
        $("#signup-store")?.focus();
        return;
      }
      if (nameVal.length < 2) {
        showFormError(signupForm, "Informe seu nome completo para continuar.");
        $("#signup-name")?.focus();
        return;
      }
      if (phoneDigits.length < 10 || (phoneDigits.length === 10 && phoneDigits[2] === "9")) {
        showFormError(signupForm, "Informe o WhatsApp completo com DDD + 9 dígitos (ex.: (51) 98196-4238).");
        $("#signup-phone")?.focus();
        return;
      }
      goToSignupStep(2);
    });

    backBtn?.addEventListener("click", () => goToSignupStep(1));

    signupForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearFormError(signupForm);
      const submitBtn = signupForm.querySelector('button[type="submit"]');
      const originalText = submitBtn?.textContent || "Ativar 7 Dias Grátis →";

      const fd = new FormData(signupForm);
      const emailVal = String(fd.get("email") || "").trim();
      const passVal = String(fd.get("password") || "");
      const passConfirmVal = String(fd.get("passwordConfirm") || "");

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
        showFormError(signupForm, "Informe um e-mail válido para acessar seu painel.");
        $("#signup-email")?.focus();
        return;
      }
      if (passVal.length < 8) {
        showFormError(signupForm, "Sua senha precisa ter no mínimo 8 caracteres.");
        passInput?.focus();
        return;
      }
      if (passVal !== passConfirmVal) {
        showFormError(signupForm, "As duas senhas digitadas não conferem. Verifique e digite novamente.");
        passConfirmInput?.focus();
        return;
      }
      if (!signupForm.querySelector("#signup-terms")?.checked) {
        showFormError(signupForm, "Você precisa aceitar os Termos de Uso e Política de Privacidade (LGPD) para criar sua conta.");
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Criando conta...";
      }

      try {
        const payload = {
          storeName: String(fd.get("storeName") || "").trim(),
          ownerName: String(fd.get("name") || "").trim(),
          whatsapp: String(fd.get("phone") || "").trim(),
          email: emailVal,
          password: passVal,
          interestedPlan: selectedInterestPlan || "",
          directCheckout: directCheckoutMode,
          termsAccepted: true,
          marketingConsent: Boolean(signupForm.querySelector("#signup-marketing")?.checked),
        };

        const res = await fetch("/api/crm/public/trial-signup", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          showFormError(signupForm, data.message || "Não foi possível criar sua conta agora. Verifique os dados.");
          return;
        }

        const targetPath = data.redirectTo || "/acesso-9f4k2m8x7q3p6v1z5n0w4r2b9d6c";
        const fullPanelUrl = data.privatePanelUrl || `${window.location.origin}${targetPath.split("?")[0]}`;
        const success = signupForm.parentElement?.querySelector(".success");
        signupForm.hidden = true;
        const stepsBar = $("#modal-signup .signup-steps-bar");
        if (stepsBar) stepsBar.hidden = true;
        if (success) {
          success.innerHTML = "";
          const title = document.createElement("strong");
          title.style.display = "block";
          title.style.marginBottom = "8px";
          title.textContent = directCheckoutMode
            ? "Conta criada! Clique abaixo para ir direto à ativação do seu plano."
            : "Conta criada! Seu teste grátis de 7 dias já está ativo.";

          const warn = document.createElement("p");
          warn.style.margin = "0 0 10px";
          warn.style.fontSize = "13px";
          warn.style.lineHeight = "1.5";
          warn.textContent = "IMPORTANTE: Copie e guarde o link exclusivo da sua empresa abaixo (também enviamos no seu WhatsApp). Por segurança, o endereço é único e aleatório:";

          const urlBox = document.createElement("div");
          urlBox.style.padding = "10px 12px";
          urlBox.style.borderRadius = "10px";
          urlBox.style.background = "rgba(6, 2, 12, 0.72)";
          urlBox.style.border = "1px solid rgba(236, 64, 132, 0.35)";
          urlBox.style.fontFamily = "monospace";
          urlBox.style.fontSize = "12px";
          urlBox.style.wordBreak = "break-all";
          urlBox.style.marginBottom = "12px";
          urlBox.textContent = fullPanelUrl;

          const btnRow = document.createElement("div");
          btnRow.style.display = "flex";
          btnRow.style.gap = "8px";
          btnRow.style.flexWrap = "wrap";

          const copyBtn = document.createElement("button");
          copyBtn.type = "button";
          copyBtn.className = "btn btn-ghost";
          copyBtn.textContent = "📋 Copiar link e guardar";
          copyBtn.addEventListener("click", async () => {
            try {
              await navigator.clipboard.writeText(fullPanelUrl);
              copyBtn.textContent = "✅ Link copiado!";
            } catch {}
          });

          const enterBtn = document.createElement("button");
          enterBtn.type = "button";
          enterBtn.className = "btn btn-primary";
          enterBtn.textContent = directCheckoutMode ? "Ir direto para pagamento →" : "Acessar meu painel agora →";
          enterBtn.addEventListener("click", () => {
            window.location.assign(targetPath);
          });

          btnRow.append(copyBtn, enterBtn);
          success.append(title, warn, urlBox, btnRow);
          success.classList.add("show");
        }
      } catch {
        showFormError(signupForm, "Falha de conexão. Tente novamente em instantes.");
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = originalText;
        }
      }
    });
  }

  // 2. REAL CLIENT LOGIN
  const loginForm = $("#form-client-login");
  if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearFormError(loginForm);
      const submitBtn = loginForm.querySelector('button[type="submit"]');
      const originalText = submitBtn?.textContent || "Entrar";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Entrando...";
      }

      try {
        const fd = new FormData(loginForm);
        const res = await fetch("/api/crm/auth/session", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: String(fd.get("email") || "").trim(),
            password: String(fd.get("password") || ""),
            rememberMe: true,
            scope: "client",
          }),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data.success) {
          showFormError(loginForm, data.message || "E-mail ou senha incorretos.");
          return;
        }

        const success = loginForm.parentElement?.querySelector(".success");
        loginForm.hidden = true;
        if (success) {
          success.textContent = "Login confirmado! Redirecionando para o seu painel...";
          success.classList.add("show");
        }
        setTimeout(() => {
          window.location.assign(data.redirectTo || "/acesso-9f4k2m8x7q3p6v1z5n0w4r2b9d6c");
        }, 500);
      } catch {
        showFormError(loginForm, "Falha de comunicação. Tente novamente.");
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = originalText;
        }
      }
    });
  }

  // 3. SPECIALIST CONTACT -> OPENS COMMERCIAL WHATSAPP
  const specForm = $("#form-specialist");
  if (specForm) {
    specForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const fd = new FormData(specForm);
      const name = String(fd.get("name") || "").trim();
      const phone = String(fd.get("phone") || "").trim();
      const message = String(fd.get("message") || "").trim();
      const text = `Olá! Sou ${name} (WhatsApp: ${phone}) e tenho interesse no plano Empresarial do Novaes CRM IA.${message ? ` Mensagem: ${message}` : ""}`;

      if (commercialWhatsappDigits) {
        const normalized = commercialWhatsappDigits.startsWith("55")
          ? commercialWhatsappDigits
          : `55${commercialWhatsappDigits}`;
        window.open(`https://wa.me/${normalized}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
      }

      const success = specForm.parentElement?.querySelector(".success");
      specForm.hidden = true;
      if (success) {
        success.textContent = commercialWhatsappDigits
          ? "Abrimos seu WhatsApp para falar direto com nosso especialista! Se não abriu automaticamente, verifique o bloqueador de pop-ups."
          : "Recebemos seu contato! Um especialista da NovaesWeb vai falar com você no WhatsApp.";
        success.classList.add("show");
      }
    });
  }
}

function startNeuralNet() {
  const canvas = document.getElementById("neural-net");
  const field = document.querySelector(".bg-motion");
  const glow = document.getElementById("cursor-glow");
  if (!canvas || !field) return;
  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const shifts = [...document.querySelectorAll(".orb-shift")];
  const nodes = [];
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, active: false };
  let width = 0;
  let height = 0;
  let frame = 0;
  let mx = 0;
  let my = 0;
  let tmx = 0;
  let tmy = 0;

  function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    const count = Math.max(28, Math.min(54, Math.round((width * height) / 28000)));
    nodes.length = 0;
    for (let i = 0; i < count; i += 1) {
      nodes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.5) * 0.28,
        r: Math.random() * 1.4 + 0.8,
      });
    }
    if (!pointer.active) {
      pointer.x = pointer.tx = width / 2;
      pointer.y = pointer.ty = height / 2;
    }
  }

  function followPointer(event) {
    if (reduce || !finePointer || event.pointerType === "touch") return;
    pointer.tx = event.clientX;
    pointer.ty = event.clientY;
    pointer.active = true;
    tmx = (event.clientX / Math.max(width, 1) - 0.5) * 2;
    tmy = (event.clientY / Math.max(height, 1) - 0.5) * 2;
    glow?.classList.add("on");
  }

  function releasePointer() {
    pointer.active = false;
    tmx = 0;
    tmy = 0;
    glow?.classList.remove("on");
  }

  function draw() {
    mx += (tmx - mx) * 0.07;
    my += (tmy - my) * 0.07;
    pointer.x += (pointer.tx - pointer.x) * 0.16;
    pointer.y += (pointer.ty - pointer.y) * 0.16;
    field.style.setProperty("--mx", mx.toFixed(3));
    field.style.setProperty("--my", my.toFixed(3));
    shifts.forEach((layer) => {
      const depth = Number(layer.dataset.depth) || 0;
      layer.style.transform = `translate3d(${(mx * depth).toFixed(2)}px, ${(my * depth).toFixed(2)}px, 0)`;
    });
    if (glow) {
      glow.style.transform = `translate3d(${pointer.x.toFixed(1)}px, ${pointer.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(1, 0, 0, 1, mx * -18, my * -18);

    for (let i = 0; i < nodes.length; i += 1) {
      const a = nodes[i];
      if (!reduce) {
        a.x += a.vx;
        a.y += a.vy;
        if (pointer.active) {
          const pullX = pointer.x - a.x;
          const pullY = pointer.y - a.y;
          const pull = Math.hypot(pullX, pullY);
          if (pull < 240 && pull > 1) {
            a.x += pullX * 0.012;
            a.y += pullY * 0.012;
          }
        }
        if (a.x < -20 || a.x > width + 20) a.vx *= -1;
        if (a.y < -20 || a.y > height + 20) a.vy *= -1;
      }
      for (let j = i + 1; j < nodes.length; j += 1) {
        const b = nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 150) {
          ctx.strokeStyle = `rgba(236, 64, 132, ${0.22 * (1 - dist / 150)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      if (pointer.active) {
        const dist = Math.hypot(a.x - pointer.x, a.y - pointer.y);
        if (dist < 190) {
          ctx.strokeStyle = `rgba(255, 120, 180, ${0.55 * (1 - dist / 190)})`;
          ctx.lineWidth = 1.15;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(pointer.x, pointer.y);
          ctx.stroke();
        }
      }
      ctx.fillStyle = i % 3 === 0 ? "rgba(255, 23, 68, 0.85)" : i % 3 === 1 ? "rgba(236, 64, 132, 0.9)" : "rgba(180, 120, 255, 0.8)";
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (pointer.active) {
      ctx.fillStyle = "rgba(255, 180, 210, 0.95)";
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!reduce) frame = requestAnimationFrame(draw);
  }

  resize();
  draw();
  window.addEventListener("pointermove", followPointer, { passive: true });
  window.addEventListener("pointerleave", releasePointer);
  document.addEventListener("mouseleave", releasePointer);
  window.addEventListener("resize", () => {
    cancelAnimationFrame(frame);
    resize();
    draw();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  startNeuralNet();
  void syncLiveMasterPlans();

  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get("cadastro") === "1") {
    marcarEntradaVista();
    openModal("modal-signup");
    try {
      window.history.replaceState({}, "", window.location.pathname + window.location.hash);
    } catch {}
  } else if (!entradaJaVista()) {
    openModal("modal-entrada");
  }
  $("#menu-toggle")?.addEventListener("click", () => {
    $(".nav")?.classList.toggle("open");
  });

  $$("[data-open]").forEach((el) => {
    el.addEventListener("click", (event) => {
      event.preventDefault();
      if ($("#modal-entrada")?.classList.contains("open")) marcarEntradaVista();
      if (el.dataset.open === "modal-signup") {
        selectedInterestPlan = el.dataset.plan || "";
        directCheckoutMode = el.dataset.direct === "1";
        const titleEl = $("#signup-title");
        const submitEl = $("#form-trial-signup button[type='submit']");
        if (titleEl) {
          titleEl.textContent = directCheckoutMode
            ? "Criar conta e assinar agora"
            : "Criar conta grátis (7 dias)";
        }
        if (submitEl) {
          submitEl.textContent = directCheckoutMode
            ? "Criar conta e pagar →"
            : "Ativar 7 Dias Grátis →";
        }
      } else if (el.dataset.plan) {
        selectedInterestPlan = el.dataset.plan;
      }
      openModal(el.dataset.open);
      $(".nav")?.classList.remove("open");
    });
  });

  $$(".niche-pill").forEach((btn) => {
    btn.addEventListener("click", () => setNiche(btn.dataset.niche));
  });
  setNiche("pizzaria");

  $("#wa-floating-btn")?.addEventListener("click", () => {
    if (commercialWhatsappDigits) {
      const normalized = commercialWhatsappDigits.startsWith("55")
        ? commercialWhatsappDigits
        : `55${commercialWhatsappDigits}`;
      const text = "Olá! Vim pelo site do Novaes CRM IA e gostaria de tirar uma dúvida sobre os planos.";
      window.open(`https://wa.me/${normalized}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    } else {
      openModal("modal-specialist");
    }
  });

  $$("[data-close]").forEach((el) => {
    el.addEventListener("click", closeModals);
  });

  $$(".modal-backdrop").forEach((modal) => {
    modal.addEventListener("click", (event) => {
      if (event.target === modal) closeModals();
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeModals();
  });

  $$(".thread").forEach((btn) => {
    btn.addEventListener("click", () => setConversation(btn.dataset.chat));
  });

  $$(".toggle button").forEach((btn) => {
    btn.addEventListener("click", () => setBilling(btn.dataset.period));
  });

  $$(".faq-item button").forEach((btn) => {
    btn.addEventListener("click", () => btn.parentElement.classList.toggle("open"));
  });

  $("#mensagem-toggle")?.addEventListener("click", () => {
    const aberta = $("#mensagem-toggle").getAttribute("aria-expanded") === "true";
    setMensagemAberta(!aberta);
  });

  $("#composer-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("#composer-input");
    const text = input.value.trim();
    if (!text) return;
    const preset = nichePresets[currentNiche] || nichePresets.pizzaria;
    $("#msg-in").textContent = text;
    $("#msg-out").textContent = preset.aiFallback;
    input.value = "";
  });

  bindLiveForms();
});
