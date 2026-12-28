require("dotenv").config();
const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.disable("x-powered-by");
app.use(express.json({ limit: "80kb" }));

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  next();
});

const apiKey = process.env.AI_API_KEY || "";
const baseUrl = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
const model = process.env.AI_MODEL || "";

// A small in-memory per-IP limiter. For production at larger scale, use a shared store.
const buckets = new Map();
function rateLimit(req, res, next) {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const windowMs = 60_000;
  const max = 20;
  let bucket = buckets.get(ip);
  if (!bucket || now - bucket.start >= windowMs) {
    bucket = { start: now, count: 0 };
  }
  bucket.count += 1;
  buckets.set(ip, bucket);
  if (bucket.count > max) {
    return res.status(429).json({ error: "درخواست‌ها زیاد شده‌اند؛ یک دقیقه دیگر دوباره امتحان کن." });
  }
  next();
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, bucket] of buckets) {
    if (now - bucket.start > 120_000) buckets.delete(ip);
  }
}, 60_000).unref();

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, configured: Boolean(apiKey && model) });
});

app.post("/api/chat", rateLimit, async (req, res) => {
  if (!apiKey || !model) {
    return res.status(503).json({
      error: "هنوز اتصال هوش مصنوعی تنظیم نشده است. مدیر سایت باید AI_API_KEY و AI_MODEL را در تنظیمات هاست وارد کند."
    });
  }

  const incoming = req.body && req.body.messages;
  if (!Array.isArray(incoming) || incoming.length === 0 || incoming.length > 20) {
    return res.status(400).json({ error: "گفت‌وگو معتبر نیست؛ پیام‌ها را کوتاه‌تر و دوباره ارسال کن." });
  }

  const messages = [];
  for (const item of incoming) {
    if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string") {
      return res.status(400).json({ error: "ساختار پیام نامعتبر است." });
    }
    const content = item.content.trim();
    if (!content || content.length > 6000) {
      return res.status(400).json({ error: "هر پیام باید بین ۱ تا ۶۰۰۰ نویسه باشد." });
    }
    messages.push({ role: item.role, content });
  }

  const payload = {
    model,
    messages: [
      {
        role: "system",
        content: "تو SADRA AI هستی؛ یک دستیار مفید، دقیق و خوش‌برخورد. به فارسی روان پاسخ بده مگر کاربر زبان دیگری بخواهد. اگر مطمئن نیستی، صادقانه بگو. پاسخ‌ها را روشن و کاربردی نگه دار."
      },
      ...messages
    ],
    temperature: 0.7
  };

  try {
    const upstream = await fetch(baseUrl + "/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45_000)
    });

    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const status = upstream.status;
      if (status === 401 || status === 403) {
        return res.status(502).json({ error: "کلید API معتبر نیست یا اجازهٔ استفاده از این مدل را ندارد. تنظیمات اتصال را بررسی کن." });
      }
      if (status === 429) {
        return res.status(502).json({ error: "سرویس هوش مصنوعی فعلاً محدودیت درخواست یا اعتبار دارد؛ کمی بعد دوباره امتحان کن." });
      }
      console.error("AI provider error:", status, data && data.error ? data.error.message : "upstream request failed");
      return res.status(502).json({ error: "سرویس هوش مصنوعی پاسخ مناسبی نداد. آدرس API و نام مدل را بررسی کن." });
    }

    const choice = data && data.choices && data.choices[0];
    const answer = choice && choice.message && choice.message.content;
    const text = typeof answer === "string"
      ? answer
      : Array.isArray(answer)
        ? answer.map(part => part && (part.text || "")).join("")
        : "";

    if (!text.trim()) {
      return res.status(502).json({ error: "پاسخ خالی از سرویس دریافت شد؛ دوباره امتحان کن." });
    }

    res.json({ reply: text });
  } catch (error) {
    console.error("AI request failed:", error.name || "Error");
    const message = error.name === "TimeoutError"
      ? "پاسخ‌گویی بیش از حد طول کشید؛ دوباره تلاش کن."
      : "اتصال به سرویس هوش مصنوعی برقرار نشد. اینترنت و تنظیمات API را بررسی کن.";
    res.status(502).json({ error: message });
  }
});

app.use(express.static(path.join(__dirname, "public")));
app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log("SADRA AI server listening on port " + PORT);
});