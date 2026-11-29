const BROKER_URL = "wss://broker.hivemq.com:8884/mqtt";
const PRESENCE_TOPIC = "orion/presence/4d8f21";
const HEARTBEAT_MS = 5000;
const STALE_MS = 12000;
const MQTT_SCRIPT = "https://unpkg.com/mqtt/dist/mqtt.min.js";

const countElement = document.querySelector(".online-count");
const peers = new Map();

let clientId = sessionStorage.getItem("orion-presence-id");
if (!clientId) {
  clientId =
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `client-${Math.random().toString(36).slice(2)}-${Date.now()}`;
  sessionStorage.setItem("orion-presence-id", clientId);
}

function renderCount() {
  if (countElement) {
    countElement.textContent = `${peers.size} online`;
  }
}

function ownTopic() {
  return `${PRESENCE_TOPIC}/${clientId}`;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Could not load ${src}`));
    document.head.appendChild(script);
  });
}

function startPresence(mqtt) {
  const client = mqtt.connect(BROKER_URL, {
    clientId,
    clean: true,
    reconnectPeriod: 2000,
    connectTimeout: 10000,
    will: {
      topic: ownTopic(),
      payload: "offline",
      qos: 0,
      retain: true,
    },
  });

  client.on("connect", () => {
    client.subscribe(`${PRESENCE_TOPIC}/+`, { qos: 0 });
    client.publish(ownTopic(), "online", { qos: 0, retain: true });
    peers.set(clientId, Date.now());
    renderCount();
  });

  client.on("message", (topic, payload, packet) => {
    const id = topic.slice(PRESENCE_TOPIC.length + 1);
    if (!id || id === clientId) return;

    if (payload.toString() === "offline") {
      peers.delete(id);
    } else {
      const seenAt = packet.retain ? Date.now() - HEARTBEAT_MS * 2 : Date.now();
      peers.set(id, seenAt);
    }

    renderCount();
  });

  client.on("offline", () => {
    if (countElement) countElement.textContent = "Connecting…";
  });

  client.on("error", (error) => {
    console.error("Presence error:", error);
    if (countElement && peers.size === 0) {
      countElement.textContent = "Offline";
    }
  });

  const heartbeat = setInterval(() => {
    if (client.connected) {
      client.publish(ownTopic(), "online", { qos: 0, retain: true });
    }
  }, HEARTBEAT_MS);

  const cleanup = setInterval(() => {
    const cutoff = Date.now() - STALE_MS;
    let changed = false;

    for (const [id, seenAt] of peers) {
      if (seenAt < cutoff) {
        peers.delete(id);
        changed = true;
      }
    }

    if (changed) renderCount();
  }, 2000);

  window.addEventListener("pagehide", () => {
    clearInterval(heartbeat);
    clearInterval(cleanup);
    client.publish(ownTopic(), "offline", { qos: 0, retain: true }, () => {
      client.end(true);
    });
    setTimeout(() => client.end(true), 500);
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  try {
    await loadScript(MQTT_SCRIPT);
    startPresence(window.mqtt);
  } catch (error) {
    console.error("Presence setup failed:", error);
    if (countElement) countElement.textContent = "Offline";
  }
});

document.addEventListener("DOMContentLoaded", () => {
  const filterButton = document.querySelector(".filter-button");
  const filterMenu = document.querySelector(".filter-menu");

  if (!filterButton || !filterMenu) return;

  function setMenu(open) {
    filterMenu.hidden = !open;
    filterButton.setAttribute("aria-expanded", String(open));
  }

  filterButton.addEventListener("click", (event) => {
    event.stopPropagation();
    setMenu(filterMenu.hidden);
  });

  filterMenu.addEventListener("click", (event) => {
    event.stopPropagation();
  });

  document.addEventListener("click", () => setMenu(false));

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setMenu(false);
  });

  filterMenu.querySelectorAll(".filter-option").forEach((option) => {
    option.addEventListener("click", () => {
      const heading = document.querySelector(".page-content h1");
      if (heading) {
        heading.textContent = option.dataset.product || option.textContent.trim();
      }

      filterMenu.querySelectorAll(".filter-option").forEach((item) => {
        item.removeAttribute("aria-current");
      });
      option.setAttribute("aria-current", "true");
      setMenu(false);
    });
  });
});

function sectionLabelFor(button) {
  const markers = [...document.querySelectorAll(".page-content h1, .product-label")];
  const buttonTop = button.getBoundingClientRect().top;
  const marker = markers
    .filter((item) => item.getBoundingClientRect().top < buttonTop)
    .pop();

  return marker ? marker.textContent.trim() : "Product";
}

function productNumberFor(button) {
  const label = sectionLabelFor(button);
  const siblings = [...document.querySelectorAll(".buy-button")].filter(
    (item) => sectionLabelFor(item) === label
  );

  return siblings.indexOf(button) + 1;
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".buy-button").forEach((button) => {
    button.addEventListener("click", () => {
      const name = `${sectionLabelFor(button)} ${productNumberFor(button)}`;
      window.open(`buy.html?name=${encodeURIComponent(name)}`, "_blank", "noopener");
    });
  });
});

document.addEventListener("DOMContentLoaded", () => {
  const buyPage = document.querySelector("[data-buy-page]");
  if (!buyPage) return;

  const params = new URLSearchParams(location.search);
  const name = params.get("name") || "Product";

  buyPage.querySelector("h1").textContent = name;
  document.title = `Buy ${name}`;
});

document.addEventListener("DOMContentLoaded", () => {
  const optionBoxes = document.querySelectorAll(".checkout-mini-box");

  optionBoxes.forEach((box) => {
    box.setAttribute("role", "button");
    box.setAttribute("tabindex", "0");
    box.setAttribute("aria-pressed", "false");

    const select = () => {
      optionBoxes.forEach((item) => {
        item.classList.remove("selected");
        item.setAttribute("aria-pressed", "false");
      });

      box.classList.add("selected");
      box.setAttribute("aria-pressed", "true");
    };

    box.addEventListener("click", select);
    box.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        select();
      }
    });
  });
});

document.addEventListener("DOMContentLoaded", () => {
  const faqItems = [...document.querySelectorAll(".faq-item")];

  faqItems.forEach((item) => {
    item.addEventListener("toggle", () => {
      if (!item.open) return;

      faqItems.forEach((other) => {
        if (other !== item) other.open = false;
      });
    });
  });
});

