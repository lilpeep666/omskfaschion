const corsHeaders = (origin, allowedOrigin) => ({
  "Access-Control-Allow-Origin": allowedOrigin === "*" ? "*" : (origin === allowedOrigin ? origin : allowedOrigin),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8",
  "Vary": "Origin"
});

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers });
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"]/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"
  })[ch]);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowedOrigin = env.SITE_ORIGIN || "*";
    const headers = corsHeaders(origin, allowedOrigin);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== "POST") {
      return json({ ok: false, error: "Method not allowed" }, 405, headers);
    }
    if (allowedOrigin !== "*" && origin !== allowedOrigin) {
      return json({ ok: false, error: "Origin not allowed" }, 403, headers);
    }
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
      return json({ ok: false, error: "Server is not configured" }, 500, headers);
    }

    let data;
    try {
      data = await request.json();
    } catch {
      return json({ ok: false, error: "Invalid JSON" }, 400, headers);
    }

    const name = String(data.name || "").trim().slice(0, 100);
    const phone = String(data.phone || "").trim().slice(0, 40);
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) {
      return json({ ok: false, error: "Invalid phone" }, 400, headers);
    }

    const text = [
      "🔔 <b>Новая заявка с сайта ОмскРемонт</b>",
      "",
      `<b>Имя:</b> ${escapeHtml(name || "Не указано")}`,
      `<b>Телефон:</b> ${escapeHtml(phone)}`,
      `<b>Тип ремонта:</b> ${escapeHtml(data.type || "Не указан")}`,
      `<b>Площадь:</b> ${escapeHtml(data.area || "Не указана")}`,
      `<b>Комментарий:</b> ${escapeHtml(data.comment || "Нет")}`,
      `<b>Источник:</b> ${escapeHtml(data.source || "Сайт")}`,
      "",
      `<i>${new Date().toLocaleString("ru-RU", { timeZone: "Asia/Omsk" })}</i>`
    ].join("\n");

    try {
      const tg = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: env.TELEGRAM_CHAT_ID,
          text,
          parse_mode: "HTML",
          disable_web_page_preview: true
        })
      });
      const result = await tg.json();
      if (!tg.ok || !result.ok) {
        return json({ ok: false, error: "Telegram delivery failed" }, 502, headers);
      }
      return json({ ok: true }, 200, headers);
    } catch {
      return json({ ok: false, error: "Telegram request failed" }, 502, headers);
    }
  }
};
