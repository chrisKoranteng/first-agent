(() => {
    "use strict";

    const API_BASE_URL = "https://first-agent.ethiodeploy.app";
    const API_TIMEOUT_MS = 35000;
    const MAX_VISIBLE_MESSAGES = 100;

    const chatBox = document.getElementById("chatBox");
    const messageInput = document.getElementById("messageInput");
    const sendButton = document.getElementById("sendButton");
    const installButton = document.getElementById("installButton");
    const installStatus = document.getElementById("installStatus");
    const connectionStatus = document.getElementById("connectionStatus");
    let typingNode = null;

    if (!chatBox || !messageInput || !sendButton || !installButton) {
        console.error("Upcode could not initialise: a required page element is missing.");
        return;
    }

    // Theme preference: light by default, with an explicit persistent toggle.
    const themeToggle = document.getElementById("themeToggle");
    const themeColorMeta = document.getElementById("themeColorMeta");
    const themeStorageKey = "upcode-theme";
    function applyTheme(theme) {
        const selected = theme === "dark" ? "dark" : "light";
        document.documentElement.dataset.theme = selected;
        if (themeColorMeta) themeColorMeta.setAttribute("content", selected === "dark" ? "#1D1714" : "#F3EBDD");
        if (themeToggle) {
            const dark = selected === "dark";
            themeToggle.setAttribute("aria-pressed", String(dark));
            themeToggle.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
            themeToggle.innerHTML = '<span class="theme-icon" aria-hidden="true">' + (dark ? '☀' : '☾') + '</span><span class="theme-label">' + (dark ? 'Light mode' : 'Dark mode') + '</span>';
        }
    }
    let savedTheme = "light";
    try {
        const preference = localStorage.getItem(themeStorageKey);
        if (preference === "dark" || preference === "light") savedTheme = preference;
    } catch (error) {
        console.warn("Theme preference storage unavailable; using light mode.", error);
    }
    applyTheme(savedTheme);
    themeToggle?.addEventListener("click", () => {
        const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
        applyTheme(nextTheme);
        try { localStorage.setItem(themeStorageKey, nextTheme); } catch (error) {
            console.warn("Could not save theme preference.", error);
        }
    });

    function setConnectionStatus(message, state) {
        if (!connectionStatus) return;
        connectionStatus.textContent = message;
        connectionStatus.dataset.state = state || "neutral";
    }

    function getSessionId() {
        const key = "upcode-session-id";
        try {
            let value = sessionStorage.getItem(key);
            if (!value) {
                value = window.crypto?.randomUUID
                    ? window.crypto.randomUUID()
                    : "upcode-" + Date.now() + "-" + Math.random().toString(36).slice(2);
                sessionStorage.setItem(key, value);
            }
            return value;
        } catch (error) {
            console.warn("Session storage unavailable; using a temporary chat session.", error);
            return window.crypto?.randomUUID
                ? window.crypto.randomUUID()
                : "upcode-" + Date.now() + "-" + Math.random().toString(36).slice(2);
        }
    }

    const sessionId = getSessionId();

    function setTyping(visible) {
        if (visible && !typingNode) {
            typingNode = document.createElement("div");
            typingNode.className = "message bot-message typing-message";
            typingNode.setAttribute("role", "status");
            typingNode.setAttribute("aria-label", "Upcode is thinking");
            const label = document.createElement("span");
            label.textContent = "Upcode is thinking";
            const dots = document.createElement("span");
            dots.className = "typing-dots";
            dots.setAttribute("aria-hidden", "true");
            for (let i = 0; i < 3; i++) dots.appendChild(document.createElement("i"));
            typingNode.append(label, dots);
            chatBox.appendChild(typingNode);
            chatBox.scrollTop = chatBox.scrollHeight;
        } else if (!visible && typingNode) {
            typingNode.remove();
            typingNode = null;
        }
    }

    function addMessage(message, className) {
        chatBox.querySelector(".welcome-panel")?.remove();
        const element = document.createElement("div");
        element.classList.add("message", className);

        if (className === "bot-message" && window.marked && window.DOMPurify) {
            element.innerHTML = window.DOMPurify.sanitize(window.marked.parse(String(message)));
        } else {
            element.textContent = String(message);
        }

        if (className === "bot-message") {
            const actions = document.createElement("div");
            actions.className = "message-actions";
            const copyButton = document.createElement("button");
            copyButton.type = "button";
            copyButton.className = "copy-response";
            copyButton.textContent = "Copy response";
            copyButton.setAttribute("aria-label", "Copy Upcode response");
            copyButton.addEventListener("click", async () => {
                try {
                    await navigator.clipboard.writeText(String(message));
                    copyButton.textContent = "Copied";
                } catch {
                    copyButton.textContent = "Copy unavailable";
                }
                window.setTimeout(() => { copyButton.textContent = "Copy response"; }, 1800);
            });
            actions.appendChild(copyButton);
            element.appendChild(actions);
        }
        chatBox.appendChild(element);
        while (chatBox.children.length > MAX_VISIBLE_MESSAGES) {
            chatBox.firstElementChild?.remove();
        }
        chatBox.scrollTop = chatBox.scrollHeight;
    }

    async function checkApi() {
        if (!navigator.onLine) {
            setConnectionStatus("You're offline. Chat needs an internet connection.", "offline");
            return false;
        }

        setConnectionStatus("Checking Upcode connection…", "checking");
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 8000);

        try {
            const response = await fetch(API_BASE_URL + "/", {
                method: "GET",
                cache: "no-store",
                signal: controller.signal
            });
            if (!response.ok) throw new Error("HTTP " + response.status);
            setConnectionStatus("Upcode is connected.", "online");
            return true;
        } catch (error) {
            console.warn("Upcode health check failed:", error);
            setConnectionStatus(
                error.name === "AbortError"
                    ? "The Upcode server is taking too long to respond."
                    : "The Upcode server is currently unreachable.",
                "offline"
            );
            return false;
        } finally {
            window.clearTimeout(timeout);
        }
    }

    let sending = false;

    async function sendMessage() {
        const message = messageInput.value.trim();
        if (!message || sending) return;

        addMessage(message, "user-message");
        messageInput.value = "";
        messageInput.style.height = "auto";
        sending = true;
        setTyping(true);
        sendButton.disabled = true;
        sendButton.setAttribute("aria-busy", "true");
        sendButton.innerHTML = 'Thinking <span aria-hidden="true">…</span>';

        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), API_TIMEOUT_MS);

        try {
            const response = await fetch(API_BASE_URL + "/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message, session_id: sessionId }),
                signal: controller.signal
            });

            let data = null;
            try {
                data = await response.json();
            } catch {
                // Handle non-JSON responses below without exposing raw server output.
            }

            if (!response.ok) {
                if (response.status === 429) {
                    throw new Error("Upcode is receiving too many requests. Please wait a little and try again.");
                }
                if (response.status >= 500) {
                    throw new Error("Upcode's AI service is temporarily unavailable. Please try again shortly.");
                }
                throw new Error(typeof data?.detail === "string"
                    ? data.detail
                    : "The request could not be completed (HTTP " + response.status + ").");
            }

            if (typeof data?.response !== "string" || !data.response.trim()) {
                throw new Error("Upcode returned an empty or unexpected response. Please try again.");
            }

            addMessage(data.response, "bot-message");
            setConnectionStatus("Upcode is connected.", "online");
        } catch (error) {
            console.error("Upcode chat request failed:", error);
            const messageText = error.name === "AbortError"
                ? "Upcode took too long to respond. Please try again."
                : error instanceof TypeError
                    ? "Couldn't reach Upcode. Check your connection and try again."
                    : error.message || "Something went wrong. Please try again.";
            addMessage(messageText, "bot-message");
            setConnectionStatus("Chat request failed. Check the connection and try again.", "offline");
        } finally {
            window.clearTimeout(timeout);
            sending = false;
            setTyping(false);
            sendButton.disabled = false;
            sendButton.removeAttribute("aria-busy");
            sendButton.innerHTML = 'Send <span aria-hidden="true">↗</span>';
            messageInput.focus();
        }
    }

    sendButton.addEventListener("click", sendMessage);

    document.querySelectorAll("[data-prompt]").forEach(button => {
        button.addEventListener("click", () => {
            if (sending) return;
            messageInput.value = button.dataset.prompt || "";
            messageInput.dispatchEvent(new Event("input", { bubbles: true }));
            messageInput.focus();
        });
    });

    messageInput.addEventListener("input", () => {
        messageInput.style.height = "auto";
        messageInput.style.height = Math.min(messageInput.scrollHeight, 132) + "px";
    });
    messageInput.addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            sendMessage();
        }
    });

    window.addEventListener("online", checkApi);
    window.addEventListener("offline", () => {
        setConnectionStatus("You're offline. Chat needs an internet connection.", "offline");
    });
    checkApi();

    // PWA installation
    let deferredPrompt = null;
    const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        window.navigator.standalone === true;

    if (isStandalone) installButton.hidden = true;

    window.addEventListener("beforeinstallprompt", event => {
        event.preventDefault();
        deferredPrompt = event;
    });

    installButton.addEventListener("click", async () => {
        if (!deferredPrompt) {
            const appleMobile = /iphone|ipad|ipod/i.test(navigator.userAgent);
            installStatus.textContent = appleMobile
                ? "On your iPhone or iPad, tap Share, then choose 'Add to Home Screen'."
                : "Open your browser menu and select 'Install app' or 'Add to Home Screen'.";
            return;
        }

        deferredPrompt.prompt();
        try {
            const choice = await deferredPrompt.userChoice;
            installStatus.textContent = choice.outcome === "accepted"
                ? "Installation started."
                : "Installation cancelled.";
        } catch (error) {
            console.warn("PWA installation prompt failed:", error);
            installStatus.textContent = "Installation isn't available in this browser right now.";
        } finally {
            deferredPrompt = null;
        }
    });

    window.addEventListener("appinstalled", () => {
        installStatus.textContent = "Upcode successfully installed.";
        installButton.hidden = true;
    });

    // Register and explicitly check for service-worker updates.
    if ("serviceWorker" in navigator) {
        window.addEventListener("load", async () => {
            try {
                const registration = await navigator.serviceWorker.register("./sw.js", {
                    updateViaCache: "none"
                });
                await registration.update();
            } catch (error) {
                console.error("Service worker registration failed:", error);
            }
        });
    }
})();
