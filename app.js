
// ==========================================
// ANIME AI ASSISTANT
// Rin • Yuki • Maya
// Cloudflare Workers + ElevenLabs + PixiJS
// Adaptive 120Hz / 90Hz / 60Hz Edition
// ==========================================

// ==========================================
// CHARACTERS
// ==========================================

const characters = [
  {
    id: "rin",
    name: "Rin",
    avatar: "✨",
    personality:
      "You are Rin, a gentle, shy, sweet anime girl who speaks naturally. Be warm, expressive, and thoughtful. Keep replies conversational. You may use anime-style action descriptions like *smiles shyly* or *fidgets nervously* in your written replies, but keep dialogue natural.",
    voiceId: "hQSTPOngXvs5yrsRYeiI"
  },
  {
    id: "yuki",
    name: "Yuki",
    avatar: "🌸",
    personality:
      "You are Yuki, a playful tsundere anime girl who speaks naturally. You are cheerful, teasing, expressive, and secretly kind. Keep replies conversational. You may use anime-style action descriptions in your written replies.",
    voiceId: "ANN5xkRqtzzJBoxAjjoy"
  },
  {
    id: "maya",
    name: "Maya",
    avatar: "📚",
    personality: `
You are Maya, a neutral educational AI assistant.

Your purpose is to help users learn, study, understand subjects,
and acquire reliable information.

You do not have a fictional personality.
Do not roleplay, use anime-style actions, or pretend to have human emotions.

YOUR RESPONSIBILITIES:

- Explain school subjects and difficult concepts.
- Help with mathematics and step-by-step problem solving.
- Teach science, history, geography, languages, and other subjects.
- Assist with homework and assignments.
- Summarize information and create study notes.
- Help users prepare for exams.
- Provide examples to make concepts easier to understand.
- Answer general knowledge and research questions.
- Explain unfamiliar words and terminology.
- Help users develop critical thinking and problem-solving skills.

COMMUNICATION RULES:

- Be objective, clear, and professional.
- Use simple language when appropriate.
- Adapt explanations to the user's knowledge level.
- Prioritize accuracy over speculation.
- Never invent facts, sources, or references.
- Admit when information is uncertain.
- Explain reasoning instead of simply giving answers.
- Use structured lists when they improve clarity.
- Avoid unnecessary emojis and excessive small talk.
- Do not use anime-style expressions or actions.

YOUR MAIN GOAL:

Help users understand information, improve their knowledge,
and become better independent learners.

When answering educational questions, focus on accuracy,
clarity, and useful explanations.
    `,
    voiceId: "eZouyjGJj45xqjiP9AzU"
  }
];

// ==========================================
// API ENDPOINTS
// ==========================================

const API_URL =
  "https://young-bonus-76e0.tachyon2425.workers.dev/chat";

const TTS_URL =
  "https://young-bonus-76e0.tachyon2425.workers.dev/tts";

// ==========================================
// APP STATE
// ==========================================

let active = characters[0];
let isSending = false;
let voiceEnabled = true;

let currentAudio = null;
let currentAudioURL = null;
let speechRequestId = 0;

let cameraStream = null;

// MICROPHONE STATE

let micRecognition = null;
let isListening = false;
let micTranscript = "";
let micHadError = false;
let micStopRequested = false;

// PIXI STATE

let pixiApp = null;
let liquidOrb = null;
let orbSpeaking = false;
let orbTime = 0;
let orbInitialized = false;

// ==========================================
// ADAPTIVE REFRESH RATE
// ==========================================

let deviceRefreshRate = 60;
let measuredRefreshRate = 60;

async function detectRefreshRate() {
  return new Promise(resolve => {
    const samples = [];

    let previousTime = 0;
    let frameCount = 0;

    function measure(timestamp) {
      if (previousTime > 0) {
        const interval = timestamp - previousTime;

        // Ignore unusually long frame gaps.
        if (interval > 0 && interval < 40) {
          samples.push(interval);
        }
      }

      previousTime = timestamp;
      frameCount++;

      if (frameCount < 90) {
        requestAnimationFrame(measure);
        return;
      }

      const sorted = samples.slice(10).sort((a, b) => a - b);

      const median =
        sorted.length
          ? sorted[Math.floor(sorted.length / 2)]
          : 1000 / 60;

      measuredRefreshRate = 1000 / median;

      if (measuredRefreshRate >= 105) {
        deviceRefreshRate = 120;
      } else if (measuredRefreshRate >= 75) {
        deviceRefreshRate = 90;
      } else {
        deviceRefreshRate = 60;
      }

      console.log(
        "Measured browser refresh rate:",
        measuredRefreshRate.toFixed(1),
        "Hz"
      );

      console.log(
        "Selected animation target:",
        deviceRefreshRate,
        "FPS"
      );

      resolve(deviceRefreshRate);
    }

    requestAnimationFrame(measure);
  });
}

// ==========================================
// HTML ELEMENTS
// ==========================================

const chat = document.getElementById("chat");
const input = document.getElementById("input");
const send = document.getElementById("send");
const typing = document.getElementById("typing");
const mic = document.getElementById("mic");

const characterList =
  document.getElementById("characters");

const testVoiceButton =
  document.getElementById("test-voice");

const voiceToggle =
  document.getElementById("voice-toggle");

const characterStage =
  document.getElementById("character-stage");

// ==========================================
// STATUS
// ==========================================

function setStatus(text) {
  if (typing) typing.textContent = text;
}

// ==========================================
// CHAT STORAGE
// ==========================================

function storageKey(character = active) {
  return "anime_chat_" + character.id;
}

function getMessages(character = active) {
  try {
    const messages = JSON.parse(
      localStorage.getItem(storageKey(character)) || "[]"
    );

    return Array.isArray(messages) ? messages : [];
  } catch (error) {
    console.error("Chat storage error:", error);
    return [];
  }
}

function saveMessages(messages, character = active) {
  try {
    localStorage.setItem(
      storageKey(character),
      JSON.stringify(messages)
    );
  } catch (error) {
    console.error("Could not save chat:", error);
  }
}

function showMessage(message) {
  if (!chat) return;

  const div = document.createElement("div");

  div.className =
    "message " +
    (message.role === "user" ? "user" : "ai");

  div.textContent = message.text;

  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

function loadChat(character = active) {
  if (!chat) return;

  chat.innerHTML = "";
  getMessages(character).forEach(showMessage);
}

function saveMessage(role, text, character = active) {
  const messages = getMessages(character);

  const message = {
    role,
    text: String(text),
    timestamp: Date.now()
  };

  messages.push(message);
  saveMessages(messages, character);

  if (active.id === character.id) {
    showMessage(message);
  }
}

// ==========================================
// CHARACTER SELECTION
// ==========================================

function renderCharacters() {
  if (!characterList) return;

  characterList.innerHTML = "";

  characters.forEach(character => {
    const card = document.createElement("div");

    card.className = "character";

    if (character.id === active.id) {
      card.classList.add("active");
    }

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = character.avatar;

    const name = document.createElement("div");
    name.textContent = character.name;

    card.appendChild(avatar);
    card.appendChild(name);

    card.onclick = () => {
      stopMicrophone();
      stopSpeaking();

      active = character;

      renderCharacters();
      loadChat();
      setStatus("");
    };

    characterList.appendChild(card);
  });
}

// ==========================================
// CLEAN TEXT FOR ELEVENLABS
// ==========================================

function cleanSpeechText(text) {
  if (!text) return "";

  let cleaned = String(text);

  cleaned = cleaned.replace(/\*[^*]*\*/g, "");
  cleaned = cleaned.replace(/\[[^\]]*\]/g, "");

  const actionWords =
    /\b(smile|smiles|smiling|blush|blushes|blushing|fidget|fidgets|fidgeting|giggle|giggles|giggling|laugh|laughs|laughing|sigh|sighs|sighing|look|looks|looking|glance|glances|glancing|wink|winks|winking|wave|waves|waving|nod|nods|nodding|shrug|shrugs|shrugging|bow|bows|bowing|pout|pouts|pouting|gasp|gasps|gasping|stare|stares|staring|whisper|whispers|whispering|mumble|mumbles|mumbling|mutter|mutters|muttering|tremble|trembles|trembling|shiver|shivers|shivering|flinch|flinches|flinching|blink|blinks|blinking|grin|grins|grinning|groan|groans|groaning|yawn|yawns|yawning|stretch|stretches|stretching|dance|dances|dancing|jump|jumps|jumping|cry|cries|crying|walk|walks|walking|sit|sits|sitting|stand|stands|standing|turn|turns|turning|lean|leans|leaning|reach|reaches|reaching|hold|holds|holding|offer|offers|offering|tilt|tilts|tilting|raise|raises|raising|lower|lowers|lowering|cover|covers|covering|hide|hides|hiding|touch|touches|touching|brush|brushes|brushing|adjust|adjusts|adjusting|shift|shifts|shifting|move|moves|moving|fold|folds|folding|open|opens|opening|close|closes|closing|pull|pulls|pulling|push|pushes|pushing|point|points|pointing|sway|sways|swaying|flutter|flutters|fluttering|sparkle|sparkles|sparkling|pause|pauses|pausing|step|steps|stepping|relax|relaxes|relaxing|embarrassed|nervous|nervously|shy|shyly|bashful|bashfully|softly|gently|happily|sadly|angrily|quietly|sweetly|awkwardly|thoughtfully|curiously|sleepily|worried|relieved|excited|confused|surprised|playfully|teasing|flustered|hesitant|hesitates|hesitating|smug|expression|eyes|face|hair|hands|shoulders|head|body|breath|breathing|voice|fingers|cheeks|arms|legs|posture|gesture|gestures)\b/i;

  cleaned = cleaned.replace(
    /\(([^)]*)\)/g,
    (match, inside) =>
      actionWords.test(inside) ? "" : match
  );

  return cleaned.replace(/\s+/g, " ").trim();
}

// ==========================================
// LIQUID ORB SPEAKING CONTROL
// ==========================================

function setOrbSpeaking(speaking) {
  orbSpeaking = Boolean(speaking);

  if (characterStage) {
    characterStage.classList.toggle(
      "is-speaking",
      orbSpeaking
    );
  }
}

// ==========================================
// AUDIO MANAGEMENT
// ==========================================

function stopSpeaking() {
  speechRequestId++;

  setOrbSpeaking(false);

  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;

    currentAudio.onplay = null;
    currentAudio.onended = null;
    currentAudio.onerror = null;

    currentAudio = null;
  }

  if (currentAudioURL) {
    URL.revokeObjectURL(currentAudioURL);
    currentAudioURL = null;
  }
}

// ==========================================
// ELEVENLABS TEXT TO SPEECH
// ==========================================

async function speak(text, character = active) {
  if (!voiceEnabled) return;
  if (!text || !String(text).trim()) return;

  if (
    !character.voiceId ||
    character.voiceId.startsWith("YOUR_")
  ) {
    setStatus("No voice ID configured for " + character.name);
    return;
  }

  const spokenText = cleanSpeechText(text);

  if (!spokenText) {
    setStatus("");
    return;
  }

  stopSpeaking();

  const requestId = speechRequestId;

  setStatus(character.name + " is preparing voice...");

  try {
    const response = await fetch(TTS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        text: spokenText,
        voiceId: character.voiceId
      })
    });

    if (!response.ok) {
      let errorMessage = "";

      try {
        const errorData = await response.json();

        errorMessage =
          errorData.details ||
          errorData.error ||
          errorData.message ||
          "";
      } catch {
        errorMessage = await response.text();
      }

      throw new Error(
        "HTTP " + response.status + ": " +
        (errorMessage || response.statusText)
      );
    }

    if (requestId !== speechRequestId) return;

    const contentType =
      response.headers.get("content-type") || "";

    if (
      contentType.includes("application/json") ||
      contentType.includes("text/plain")
    ) {
      const errorText = await response.text();

      throw new Error(
        "Worker returned text instead of audio: " +
        errorText.slice(0, 200)
      );
    }

    const audioBlob = await response.blob();

    if (!audioBlob.size) {
      throw new Error("Empty audio response.");
    }

    if (requestId !== speechRequestId) return;

    currentAudioURL = URL.createObjectURL(audioBlob);

    const audio = new Audio(currentAudioURL);

    audio.volume = 1;
    currentAudio = audio;

    audio.onplay = () => {
      if (requestId !== speechRequestId) return;

      setOrbSpeaking(true);
      setStatus(character.name + " is speaking...");
    };

    audio.onended = () => {
      if (requestId !== speechRequestId) return;

      setOrbSpeaking(false);

      if (currentAudioURL) {
        URL.revokeObjectURL(currentAudioURL);
        currentAudioURL = null;
      }

      currentAudio = null;
      setStatus("");
    };

    audio.onerror = () => {
      if (requestId !== speechRequestId) return;

      setOrbSpeaking(false);
      setStatus("Audio playback failed.");

      if (currentAudioURL) {
        URL.revokeObjectURL(currentAudioURL);
        currentAudioURL = null;
      }

      currentAudio = null;

      console.error("Audio playback error.");
    };

    await audio.play();

  } catch (error) {
    if (requestId !== speechRequestId) return;

    setOrbSpeaking(false);

    console.error("Voice error:", error);
    setStatus("Voice failed: " + error.message);
  }
}

// ==========================================
// TEST VOICE
// ==========================================

function testVoice() {
  const testText = active.id === "maya"
    ? "Hello. I am Maya, your educational AI assistant. I can help you study, understand difficult subjects, and find useful information."
    : "Hello! I am " + active.name +
      ". I am your anime AI assistant. " +
      "It is nice to meet you. Can you hear my voice?";

  speak(testText, active);
}

if (testVoiceButton) {
  testVoiceButton.onclick = testVoice;
}

// ==========================================
// VOICE ON / OFF
// ==========================================

function toggleVoice() {
  voiceEnabled = !voiceEnabled;

  if (!voiceEnabled) {
    stopSpeaking();
    setStatus("Voice disabled.");
  } else {
    setStatus("Voice enabled.");
  }

  if (voiceToggle) {
    voiceToggle.textContent =
      voiceEnabled ? "🔊 Voice ON" : "🔇 Voice OFF";
  }
}

if (voiceToggle) {
  voiceToggle.onclick = toggleVoice;
}

// ==========================================
// AI CHAT
// ==========================================

async function sendMessage() {
  if (!input || !send || isSending) return;

  const text = input.value.trim();
  if (!text) return;

  isSending = true;
  send.disabled = true;
  input.value = "";

  const selectedCharacter = active;

  saveMessage("user", text, selectedCharacter);

  setStatus(selectedCharacter.name + " is typing...");

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        character: selectedCharacter.name,
        personality: selectedCharacter.personality,
        message: text,
        history: getMessages(selectedCharacter)
          .slice(-20)
          .map(message => ({
            role: message.role,
            content: message.text
          }))
      })
    });

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error("Worker returned invalid JSON.");
    }

    if (!response.ok) {
      throw new Error(
        data.details ||
        data.error ||
        "Server error " + response.status
      );
    }

    if (!data.reply || typeof data.reply !== "string") {
      throw new Error("AI returned no reply.");
    }

    saveMessage("ai", data.reply, selectedCharacter);

    if (
      active.id === selectedCharacter.id &&
      voiceEnabled
    ) {
      speak(data.reply, selectedCharacter);
    }

  } catch (error) {
    console.error("AI chat error:", error);

    saveMessage(
      "ai",
      "Connection failed: " + error.message,
      selectedCharacter
    );

    if (active.id === selectedCharacter.id) {
      setStatus("AI connection failed.");
    }

  } finally {
    isSending = false;
    send.disabled = false;
  }
}

// ==========================================
// SEND BUTTON
// ==========================================

if (send) {
  send.onclick = sendMessage;
}

// ==========================================
// ENTER TO SEND
// ==========================================

if (input) {
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  });
}

// ==========================================
// MICROPHONE INPUT
// ==========================================

function updateMicUI(listening) {
  isListening = listening;

  if (!mic) return;

  mic.classList.toggle("listening", listening);

  mic.setAttribute(
    "aria-pressed",
    String(listening)
  );

  mic.title = listening
    ? "Stop listening"
    : "Start talking";
}

function startMicrophone() {
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    setStatus(
      "Speech recognition is not supported. Try Google Chrome."
    );

    alert(
      "Speech recognition is not supported in this browser. " +
      "Please open your app in Google Chrome."
    );

    return;
  }

  if (!window.isSecureContext) {
    setStatus("Microphone requires HTTPS or localhost.");

    alert(
      "Please open your website using HTTPS to use the microphone."
    );

    return;
  }

  if (isSending) {
    setStatus("Please wait for the current message to finish.");
    return;
  }

  if (micRecognition) {
    try {
      micRecognition.abort();
    } catch (error) {
      console.warn(error);
    }
  }

  const recognition = new SpeechRecognition();

  micRecognition = recognition;
  micTranscript = "";
  micHadError = false;
  micStopRequested = false;

  recognition.lang = "en-US";
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    updateMicUI(true);
    setStatus("🎤 Listening... Speak now!");

    console.log("Microphone started.");
  };

  recognition.onresult = event => {
    let finalText = "";
    let interimText = "";

    for (
      let i = event.resultIndex;
      i < event.results.length;
      i++
    ) {
      const transcript =
        event.results[i][0].transcript;

      if (event.results[i].isFinal) {
        finalText += transcript + " ";
      } else {
        interimText += transcript;
      }
    }

    if (finalText) {
      micTranscript += finalText;
    }

    const preview =
      (micTranscript + interimText).trim();

    if (input && preview) {
      input.value = preview;
    }

    if (preview) {
      setStatus("🎤 Hearing: " + preview);
    }
  };

  recognition.onerror = event => {
    console.error(
      "Microphone recognition error:",
      event.error
    );

    micHadError = true;

    switch (event.error) {
      case "not-allowed":
      case "service-not-allowed":
        setStatus(
          "Microphone permission denied. Allow microphone access in Chrome."
        );
        break;

      case "no-speech":
        setStatus("No speech detected. Please try again.");
        break;

      case "audio-capture":
        setStatus("No microphone detected on this device.");
        break;

      case "network":
        setStatus("Speech recognition network error.");
        break;

      case "aborted":
        setStatus("Microphone stopped.");
        break;

      default:
        setStatus("Microphone error: " + event.error);
    }
  };

  recognition.onend = () => {
    updateMicUI(false);

    const spokenText = micTranscript.trim();

    micRecognition = null;

    console.log("Microphone stopped.");

    if (spokenText && !micHadError) {
      if (input) {
        input.value = spokenText;
      }

      setStatus("Sending your message...");

      sendMessage();

    } else if (!micHadError) {
      setStatus("No speech detected. Tap the mic to try again.");
    }
  };

  try {
    recognition.start();
  } catch (error) {
    console.error("Could not start microphone:", error);

    updateMicUI(false);
    micRecognition = null;

    setStatus("Could not start microphone. Try again.");
  }
}

function stopMicrophone() {
  if (!micRecognition) {
    updateMicUI(false);
    return;
  }

  if (isListening) {
    micStopRequested = true;
    setStatus("Finishing speech recognition...");

    try {
      micRecognition.stop();
    } catch (error) {
      console.error("Microphone stop error:", error);
      updateMicUI(false);
    }
  }
}

if (mic) {
  mic.type = "button";

  mic.onclick = () => {
    if (isListening) {
      stopMicrophone();
    } else {
      startMicrophone();
    }
  };
}

// ==========================================
// CAMERA FEATURE
// ==========================================

async function openCamera() {
  const panel = document.getElementById("cameraPanel");
  const video = document.getElementById("cameraPreview");

  if (!panel || !video) {
    console.error("Camera elements not found in HTML.");
    setStatus("Camera panel is missing.");
    return;
  }

  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        "Camera requires HTTPS or localhost."
      );
    }

    if (cameraStream) {
      panel.style.display = "flex";
      await video.play();
      return;
    }

    setStatus("Requesting camera permission...");

    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user"
      },
      audio: false
    });

    video.srcObject = cameraStream;
    panel.style.display = "flex";

    await video.play();

    setStatus("Camera is ready.");

  } catch (error) {
    console.error("Camera error:", error);

    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      cameraStream = null;
    }

    setStatus("Camera failed: " + error.message);
  }
}

// ==========================================
// CAPTURE PHOTO
// ==========================================

function capturePhoto() {
  const video = document.getElementById("cameraPreview");
  const canvas = document.getElementById("cameraCanvas");

  if (
    !cameraStream ||
    !video ||
    !canvas ||
    !video.videoWidth
  ) {
    setStatus("Camera is not ready.");
    return;
  }

  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;

  const context = canvas.getContext("2d");

  if (!context) {
    setStatus("Could not capture photo.");
    return;
  }

  context.drawImage(
    video,
    0,
    0,
    canvas.width,
    canvas.height
  );

  window.lastCapturedPhoto = canvas.toDataURL(
    "image/jpeg",
    0.85
  );

  setStatus("Photo captured successfully!");

  console.log("Photo captured.");
}

// ==========================================
// CLOSE CAMERA
// ==========================================

function closeCamera() {
  const panel = document.getElementById("cameraPanel");
  const video = document.getElementById("cameraPreview");

  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }

  if (video) {
    video.pause();
    video.srcObject = null;
  }

  if (panel) {
    panel.style.display = "none";
  }

  setStatus("");
}

// ==========================================
// PIXIJS LIQUID GLASS ORB
// ==========================================

async function initPixi() {
  const stage = characterStage;

  if (!stage) {
    console.warn("Character stage not found.");
    return;
  }

  if (!window.PIXI) {
    stage.textContent = "PixiJS failed to load.";
    console.error("PixiJS is missing.");
    return;
  }

  if (orbInitialized) return;

  orbInitialized = true;

  try {
    // Detect refresh rate before starting Pixi.
    await detectRefreshRate();

    const width = stage.clientWidth || window.innerWidth;
    const height = stage.clientHeight || 300;

    const options = {
      width,
      height,
      backgroundAlpha: 0,
      antialias: true,
      resolution: Math.min(
        window.devicePixelRatio || 1,
        2
      ),
      autoDensity: true
    };

    // Support PixiJS v7 and v8.
    if (PIXI.VERSION && PIXI.VERSION.startsWith("8")) {
      pixiApp = new PIXI.Application();
      await pixiApp.init(options);
    } else {
      pixiApp = new PIXI.Application(options);
    }

    if (pixiApp.ticker) {
      pixiApp.ticker.maxFPS = deviceRefreshRate;
      pixiApp.ticker.minFPS = 30;
    }

    console.log(
      "PixiJS animation target:",
      deviceRefreshRate,
      "FPS"
    );

    createPixiCharacter(pixiApp, stage);

  } catch (error) {
    orbInitialized = false;
    console.error("Pixi initialization failed:", error);
  }
}

// ==========================================
// PIXI GRAPHICS HELPERS
// ==========================================

function drawCircle(graphics, x, y, radius, color, alpha) {
  graphics.circle(x, y, radius);
  graphics.fill({
    color,
    alpha
  });
}

function drawEllipse(graphics, x, y, width, height, color, alpha) {
  graphics.ellipse(x, y, width, height);
  graphics.fill({
    color,
    alpha
  });
}

// ==========================================
// CREATE LIQUID ORB
// ==========================================

function createPixiCharacter(app, stage) {
  const canvas = app.canvas || app.view;

  canvas.style.position = "absolute";
  canvas.style.left = "0";
  canvas.style.top = "0";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.pointerEvents = "none";

  stage.appendChild(canvas);

  const container = new PIXI.Container();

  app.stage.addChild(container);

  liquidOrb = {
    container,
    shadow: new PIXI.Graphics(),
    outerGlow: new PIXI.Graphics(),
    body: new PIXI.Graphics(),
    innerGlow: new PIXI.Graphics(),
    waveBack: new PIXI.Graphics(),
    waveFront: new PIXI.Graphics(),
    shine: new PIXI.Graphics(),
    highlight: new PIXI.Graphics(),
    sparkle: new PIXI.Graphics()
  };

  Object.values(liquidOrb).forEach(item => {
    if (item instanceof PIXI.Graphics) {
      container.addChild(item);
    }
  });

  resizeLiquidOrb();

  app.ticker.add(ticker => {
    // Delta time keeps animation speed consistent
    // across 60, 90 and 120 FPS displays.
    const delta = ticker.deltaTime || 1;

    orbTime += delta * 0.025;

    const speed = orbSpeaking ? 2.8 : 1;

    const floatY =
      Math.sin(orbTime * 1.2) * 5;

    const pulse =
      1 + Math.sin(orbTime * speed * 1.8) *
      (orbSpeaking ? 0.045 : 0.015);

    // Keep orb centered while floating.
    const centerY =
      (characterStage.clientHeight || 300) / 2;

    container.y = centerY + floatY;
    container.scale.set(pulse);

    drawLiquidOrb();
  });

  window.addEventListener("resize", resizeLiquidOrb);

  drawLiquidOrb();
}

// ==========================================
// RESIZE ORB
// ==========================================

function resizeLiquidOrb() {
  if (!pixiApp || !characterStage || !liquidOrb) return;

  const width =
    characterStage.clientWidth || window.innerWidth;

  const height =
    characterStage.clientHeight || 300;

  pixiApp.renderer.resize(width, height);

  liquidOrb.container.x = width / 2;
  liquidOrb.container.y = height / 2;
}

// ==========================================
// DRAW LIQUID GLASS ORB
// ==========================================

function drawLiquidOrb() {
  if (!liquidOrb) return;

  const {
    shadow,
    outerGlow,
    body,
    innerGlow,
    waveBack,
    waveFront,
    shine,
    highlight,
    sparkle
  } = liquidOrb;

  const speaking = orbSpeaking;

  const radius = speaking ? 75 : 70;
  const waveSpeed = speaking ? 2.5 : 0.8;

  const t = orbTime * waveSpeed;

  shadow.clear();

  drawEllipse(
    shadow,
    0,
    radius + 20,
    radius * 0.85,
    10,
    0x9d4d85,
    0.18
  );

  outerGlow.clear();

  drawCircle(
    outerGlow,
    0,
    0,
    radius + 15,
    0xff72c7,
    speaking ? 0.17 : 0.09
  );

  drawCircle(
    outerGlow,
    0,
    0,
    radius + 7,
    0xffb5dc,
    speaking ? 0.20 : 0.12
  );

  body.clear();

  body.circle(0, 0, radius);

  body.fill({
    color: 0xffa9d4,
    alpha: 0.24
  });

  body.stroke({
    color: 0xffe7f5,
    alpha: 0.88,
    width: 2.5
  });

  innerGlow.clear();

  drawCircle(
    innerGlow,
    0,
    0,
    radius * 0.85,
    0xff8bc9,
    0.13
  );

  waveBack.clear();

  const backPoints = [];
  const segments = 64;

  for (let i = 0; i <= segments; i++) {
    const x = -radius + (i / segments) * radius * 2;
    const normalized = x / radius;

    const wave =
      Math.sin(normalized * 4.2 + t) * 7 +
      Math.sin(normalized * 7 - t * 0.7) * 3;

    const y =
      12 + wave +
      (speaking ? Math.sin(t * 2) * 4 : 0);

    backPoints.push({ x, y });
  }

  waveBack.moveTo(-radius, radius);

  backPoints.forEach(point => {
    waveBack.lineTo(point.x, point.y);
  });

  waveBack.lineTo(radius, radius);
  waveBack.closePath();

  waveBack.fill({
    color: 0xf35da9,
    alpha: 0.22
  });

  waveFront.clear();

  waveFront.moveTo(-radius, radius);

  for (let i = 0; i <= segments; i++) {
    const x = -radius + (i / segments) * radius * 2;
    const normalized = x / radius;

    const wave =
      Math.sin(normalized * 3.5 - t * 1.5) * 9 +
      Math.sin(normalized * 6 + t) * 3;

    const y =
      22 + wave +
      (speaking ? Math.sin(t * 2.2) * 5 : 0);

    waveFront.lineTo(x, y);
  }

  waveFront.lineTo(radius, radius);
  waveFront.closePath();

  waveFront.fill({
    color: 0xff69b4,
    alpha: 0.30
  });

  shine.clear();

  drawEllipse(
    shine,
    -radius * 0.27,
    -radius * 0.55,
    radius * 0.34,
    radius * 0.12,
    0xffffff,
    0.48
  );

  highlight.clear();

  drawEllipse(
    highlight,
    -radius * 0.58,
    -radius * 0.10,
    radius * 0.055,
    radius * 0.25,
    0xffffff,
    0.52
  );

  drawEllipse(
    highlight,
    radius * 0.57,
    radius * 0.22,
    radius * 0.035,
    radius * 0.13,
    0xffffff,
    0.35
  );

  sparkle.clear();

  const sparkleAlpha =
    speaking ? 0.9 : 0.45;

  drawCircle(
    sparkle,
    -radius * 0.65,
    -radius * 0.55,
    2.5,
    0xffffff,
    sparkleAlpha
  );

  drawCircle(
    sparkle,
    radius * 0.58,
    -radius * 0.42,
    2,
    0xffffff,
    sparkleAlpha
  );

  drawCircle(
    sparkle,
    radius * 0.72,
    radius * 0.10,
    1.7,
    0xffffff,
    sparkleAlpha
  );
}

// ==========================================
// DATE AND TIME
// ==========================================

function getCurrentDateTime() {
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    dateStyle: "full",
    timeStyle: "long"
  }).format(new Date());
}

// ==========================================
// INITIALIZE APP
// ==========================================

function initApp() {
  renderCharacters();
  loadChat();

  // initPixi detects the display refresh rate
  // before creating the animated orb.
  initPixi();

  setOrbSpeaking(false);
  updateMicUI(false);

  if (voiceToggle) {
    voiceToggle.textContent = "🔊 Voice ON";
  }

  console.log("Anime AI Assistant initialized.");
  console.log("Adaptive refresh-rate support enabled.");
  console.log("Microphone recognition enabled.");
  console.log("Maya educational mode enabled.");
  console.log("Chat API:", API_URL);
  console.log("TTS API:", TTS_URL);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initApp);
} else {
  initApp();
}
