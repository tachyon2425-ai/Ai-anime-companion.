
const characters = [
  {
    id: "rin",
    name: "Rin",
    avatar: "✨",
    personality: "You are Rin, a gentle and shy anime girl who speaks naturally."
  },
  {
    id: "yuki",
    name: "Yuki",
    avatar: "🌸",
    personality: "You are Yuki, a playful and cheerful anime girl."
  },
  {
    id: "maya",
    name: "Maya",
    avatar: "🌙",
    personality: "You are Maya, a calm and thoughtful anime girl."
  }
];

const API_URL =
  "https://restless-cake-56ae.tachyon2425.workers.dev/chat";

let active = characters[0];
let isSending = false;

const chat = document.getElementById("chat");
const input = document.getElementById("input");
const send = document.getElementById("send");
const typing = document.getElementById("typing");

function storageKey() {
  return "anime_chat_" + active.id;
}

function getMessages() {
  try {
    return JSON.parse(
      localStorage.getItem(storageKey()) || "[]"
    );
  } catch {
    return [];
  }
}

function showMessage(message) {
  const div = document.createElement("div");

  div.className =
    "message " +
    (message.role === "user" ? "user" : "ai");

  div.textContent = message.text;

  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

function loadChat() {
  chat.innerHTML = "";
  getMessages().forEach(showMessage);
}

function saveMessage(role, text) {
  const messages = getMessages();

  messages.push({ role, text });

  localStorage.setItem(
    storageKey(),
    JSON.stringify(messages)
  );

  showMessage({ role, text });
}

function renderCharacters() {
  const list = document.getElementById("characters");
  list.innerHTML = "";

  characters.forEach(character => {
    const card = document.createElement("div");

    card.className = "character";

    if (character.id === active.id) {
      card.classList.add("active");
    }

    card.innerHTML = `
      <div class="avatar">${character.avatar}</div>
      <div>${character.name}</div>
    `;

    card.onclick = () => {
      if (isSending) return;

      active = character;
      renderCharacters();
      loadChat();
    };

    list.appendChild(card);
  });
}

async function sendMessage() {
  const text = input.value.trim();

  if (!text || isSending) return;

  isSending = true;
  send.disabled = true;
  input.value = "";

  saveMessage("user", text);

  typing.textContent =
    active.name + " is typing...";

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        character: active.name,
        personality: active.personality,
        message: text
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.details || data.error || "Server error " + response.status
      );
    }

    if (!data.reply) {
      throw new Error("AI returned no reply");
    }

    saveMessage("ai", data.reply);

  } catch (error) {
    console.error("AI error:", error);

    saveMessage(
      "ai",
      "Connection failed: " + error.message
    );

  } finally {
    typing.textContent = "";
    send.disabled = false;
    isSending = false;
  }
}

send.onclick = sendMessage;

input.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    sendMessage();
  }
});

renderCharacters();
loadChat();
