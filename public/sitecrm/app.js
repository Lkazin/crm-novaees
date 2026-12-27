const conversations = {
  ana: {
    name: "Ana Silva",
    avatar: "/sitecrm/assets/avatar-ana.jpg",
    preview: "Vocês fazem entregas?",
    incoming: "Olá! Vocês fazem entregas?",
    outgoing: "Olá! Sim, entregamos no seu bairro. 🚚",
  },
  carlos: {
    name: "Carlos Mendes",
    avatar: "/sitecrm/assets/avatar-carlos.jpg",
    preview: "Gostaria de um orçamento.",
    incoming: "Gostaria de um orçamento.",
    outgoing: "Claro! Posso te enviar as opções e valores agora.",
  },
  mariana: {
    name: "Mariana Costa",
    avatar: "/sitecrm/assets/avatar-mariana.jpg",
    preview: "Qual o prazo de entrega?",
    incoming: "Qual o prazo de entrega?",
    outgoing: "O prazo médio é de 2 a 4 dias úteis, conforme a região.",
  },
  rafael: {
    name: "Rafael Lima",
    avatar: "/sitecrm/assets/avatar-rafael.jpg",
    preview: "Vocês têm em estoque?",
    incoming: "Vocês têm em estoque?",
    outgoing: "Sim, temos unidades disponíveis. Quer que eu reserve uma?",
  },
};

const prices = {
  monthly: { essencial: "79,80", profissional: "139,90", empresarial: "298,00" },
  yearly: { essencial: "63,84", profissional: "111,92", empresarial: "238,40" },
};

let currentPeriod = "monthly";
let selectedInterestPlan = "";
let commercialWhatsappDigits = "";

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
  const data = conversations[id];
  if (!data) return;
  $$(".thread").forEach((btn) => btn.classList.toggle("active", btn.dataset.chat === id));
  $("#chat-name").textContent = data.name;
  const avatar = $("#chat-avatar");
  if (avatar) avatar.src = data.avatar;
  $("#msg-in").textContent = data.incoming;
  $("#msg-out").textContent = data.outgoing;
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
      commercialWhatsappDigits = data.commercialWhatsapp.replace(/\D/g, "");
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

        const setupEl = document.querySelector(`[data-setup="${key}"]`);
        if (setupEl) {
          if (plan.hasSetupFee && plan.setupFee) {
            setupEl.textContent = `+ Taxa de implantação única: R$ ${plan.setupFee}`;
            setupEl.hidden = false;
          } else {
            setupEl.hidden = true;
          }
        }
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

function bindLiveForms() {
  // 1. REAL SELF-SERVICE 7-DAY TRIAL SIGNUP
  const signupForm = $("#form-trial-signup");
  if (signupForm) {
    signupForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearFormError(signupForm);
      const submitBtn = signupForm.querySelector('button[type="submit"]');
      const originalText = submitBtn?.textContent || "Começar teste";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Criando conta...";
      }

      try {
        const fd = new FormData(signupForm);
        const payload = {
          storeName: String(fd.get("storeName") || "").trim(),
          ownerName: String(fd.get("name") || "").trim(),
          whatsapp: String(fd.get("phone") || "").trim(),
          email: String(fd.get("email") || "").trim(),
          password: String(fd.get("password") || ""),
          interestedPlan: selectedInterestPlan || "",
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

        const success = signupForm.parentElement?.querySelector(".success");
        signupForm.hidden = true;
        if (success) {
          success.textContent = "Conta criada com sucesso! Seu teste grátis de 7 dias já está ativo. Entrando no seu painel...";
          success.classList.add("show");
        }
        setTimeout(() => {
          window.location.assign(data.redirectTo || "/cliente");
        }, 900);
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
          window.location.assign(data.redirectTo || "/cliente");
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

  if (!entradaJaVista()) openModal("modal-entrada");
  $("#menu-toggle")?.addEventListener("click", () => {
    $(".nav")?.classList.toggle("open");
  });

  $$("[data-open]").forEach((el) => {
    el.addEventListener("click", (event) => {
      event.preventDefault();
      if ($("#modal-entrada")?.classList.contains("open")) marcarEntradaVista();
      if (el.dataset.plan) {
        selectedInterestPlan = el.dataset.plan;
      }
      openModal(el.dataset.open);
      $(".nav")?.classList.remove("open");
    });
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
    $("#msg-in").textContent = text;
    $("#msg-out").textContent = "Recebi sua mensagem. Já estou verificando isso para você.";
    input.value = "";
  });

  bindLiveForms();
});
