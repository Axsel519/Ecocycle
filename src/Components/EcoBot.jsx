import React, { useState, useRef, useEffect } from "react";
import "../Styles/Ecobot.css";

const BOT_AVATAR = "/images/EcoBot.jpg";
const API_URL = "http://localhost:5000/api/ai/chat";
const LOCALES = {
  en: {
    welcome:
      "Welcome to EcoBot! 🌱 I'm your EcoCycle Assistant.\nAsk me about your EcoPoints balance, recent pickup orders, available rewards, or material rates!",
    suggestions: [
      "What is my points balance?",
      "Status of my last order?",
      "What rewards can I redeem?",
      "Cardboard & cans rates?",
    ],
    placeholder: "Type your question here...",
    error:
      "Sorry, couldn't connect to the server right now. Please make sure the backend is running.",
    switchBtn: "عربي",
  },
  ar: {
    welcome:
      "أهلاً بك في EcoBot! 🌱 أنا مساعدك الذكي في EcoCycle.\nاسألني عن رصيد نقاطك، حالة طلباتك، الجوائز المتاحة، أو أسعار الخامات وطريقة حساب النقاط!",
    suggestions: [
      "كام رصيد نقاطي دلوقتي؟",
      "إيه حالة آخر طلب ليا؟",
      "أقدر أستبدل نقاطي بإيه؟",
      "إيه أسعار الكرتون والكانز؟",
    ],
    placeholder: "اكتب سؤالك هنا...",
    error:
      "عذراً، تعذر الاتصال بالسيرفر حالياً. تأكد أن الباك إند يعمل ثم حاول مرة أخرى.",
    switchBtn: "EN",
  },
};

const hasArabic = (text) => /[\u0600-\u06FF]/.test(text);

function EcoBot() {
  const [lang, setLang] = useState("en");
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    { id: 1, sender: "bot", text: LOCALES.en.welcome },
  ]);

  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, isOpen]);

  const toggleLanguage = () => {
    const targetLang = lang === "en" ? "ar" : "en";
    setLang(targetLang);

    if (messages.length === 1) {
      setMessages([
        { id: 1, sender: "bot", text: LOCALES[targetLang].welcome },
      ]);
    }
  };

  const fetchBotReply = async (text, history) => {
    const token = localStorage.getItem("authToken");
    const headers = { "Content-Type": "application/json" };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(API_URL, {
      method: "POST",
      headers,
      body: JSON.stringify({
        message: text,
        history: history.map(({ sender, text: msgText }) => ({
          sender,
          text: msgText,
        })),
      }),
    });

    if (!res.ok) {
      throw new Error(`Request failed with status ${res.status}`);
    }

    const data = await res.json();
    return data.reply;
  };

  const sendMessage = async (rawText) => {
    const cleanText = rawText.trim();
    if (!cleanText || loading) return;

    const userMessage = {
      id: Date.now(),
      sender: "user",
      text: cleanText,
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const reply = await fetchBotReply(cleanText, nextHistory);
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, sender: "bot", text: reply },
      ]);
    } catch (err) {
      console.error("Chat error:", err);
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, sender: "bot", text: LOCALES[lang].error },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const currentText = LOCALES[lang];

  return (
    <div className="ecobot-wrapper">
      {isOpen && (
        <div className="ecobot-window">
          <div className="ecobot-header">
            <div className="ecobot-header-brand">
              <img
                src={BOT_AVATAR}
                alt="EcoBot"
                className="ecobot-header-avatar"
              />
              <div>
                <h4>EcoBot Assistant</h4>
                <span className="ecobot-status-text">● Online</span>
              </div>
            </div>

            <div className="ecobot-header-actions">
              <button
                type="button"
                className="ecobot-lang-btn"
                onClick={toggleLanguage}
                title="Switch Language"
              >
                {currentText.switchBtn}
              </button>

              <button
                type="button"
                className="ecobot-close-btn"
                onClick={() => setIsOpen(false)}
                aria-label="Close Chat"
              >
                ×
              </button>
            </div>
          </div>

          <div className="ecobot-body">
            {messages.map((msg) => {
              const isRtl = hasArabic(msg.text);
              return (
                <div
                  key={msg.id}
                  className={`ecobot-row ${
                    msg.sender === "user" ? "is-user" : "is-bot"
                  }`}
                >
                  {msg.sender === "bot" && (
                    <img
                      src={BOT_AVATAR}
                      alt="Bot"
                      className="ecobot-row-avatar"
                    />
                  )}
                  <div
                    className={`ecobot-bubble ${isRtl ? "rtl" : ""}`}
                    dir={isRtl ? "rtl" : "ltr"}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })}

            {messages.length === 1 && !loading && (
              <div
                className="ecobot-suggestions"
                dir={lang === "ar" ? "rtl" : "ltr"}
              >
                {currentText.suggestions.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="ecobot-chip"
                    onClick={() => sendMessage(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}

            {loading && (
              <div className="ecobot-row is-bot">
                <img src={BOT_AVATAR} alt="Bot" className="ecobot-row-avatar" />
                <div className="ecobot-bubble ecobot-typing">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          <form className="ecobot-footer" onSubmit={handleSubmit}>
            <input
              type="text"
              dir="auto"
              placeholder={currentText.placeholder}
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button type="submit" disabled={!input.trim() || loading}>
              <i className="bi bi-send-fill"></i>
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        className="ecobot-trigger"
        onClick={() => setIsOpen((prev) => !prev)}
        title="Ask EcoBot"
      >
        <img src={BOT_AVATAR} alt="EcoBot" className="ecobot-trigger-img" />
        <span className="ecobot-status-dot"></span>
      </button>
    </div>
  );
}

export default EcoBot;
