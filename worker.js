export default {
  async fetch(request, env) {
    if (request.method !== "POST") {
      return new Response("OK", { status: 200 });
    }

    try {
      const body = await request.json();
      const events = body.events || [];

      for (const event of events) {
        if (event.type === "message" && event.message.type === "text") {
          const userText = event.message.text.trim();
          const replyToken = event.replyToken;

          const aiReply = await askGemini(userText, env.GEMINI_API_KEY);
          await replyToLine(replyToken, aiReply, env.LINE_CHANNEL_ACCESS_TOKEN);
        }
      }

      return new Response("OK", { status: 200 });
    } catch (err) {
      console.error("WORKER_ERR:", err.message);
      return new Response("OK", { status: 200 });
    }
  },
};

async function askGemini(userText, apiKey) {
  if (!apiKey) {
    return "ระบบ AI แจ้งเตือน: ไม่พบ GEMINI_API_KEY ใน Cloudflare Settings";
  }

  const systemPrompt = `คุณคือแอดมินผู้ช่วยของ faredrive (fare-drive.com) บริการเช่ารถพร้อมคนขับทั่วไทยในงบที่คุณตั้งเองได้ และระบบหลังบ้านสำหรับแอดมิน/ทีมงานส่งงานโต๊ะ
- ตอบเป็นภาษาเดียวกับที่ลูกค้าถาม (รองรับ 4 ภาษา: ไทย, อังกฤษ, จีน, รัสเซีย)
- เบอร์โทรติดต่อ: 095-4869796
- เว็บไซต์: fare-drive.com (ใช้งานได้ทันที)
- การจองรถสำหรับลูกค้า: ปรับราคาเพิ่ม-ลดทีละ 100 บาท หรือพิมพ์ตัวเลขเองได้ มีปุ่มตารางราคามาตรฐานในหัวข้อ 1, เลือกรถได้ทั้ง Sedan, SUV 5-7 ที่นั่ง (Fortuner/Pajero/MU-X), MPV (Innova Crysta/H-1 ฯลฯ), เลือกกดตำแหน่งของฉันในหัวข้อ 2 ได้ฟรี, ระบุจำนวนคน/กระเป๋าในหัวข้อ 3
- สำหรับคนขับ/ทีมงาน/แอดมินส่งงานโต๊ะ (fare-drive.com?ref=FD101): หาลูกค้า งานไม่ปนกัน คอมมิชชันอัตโนมัติ ค่าบริการ 199 บาท หรือตลอดชีพ 499 บาท ทดลองใช้ฟรี 3 วันเต็มที่ fare-drive.com
- ตอบให้กระชับ สุภาพ เป็นกันเอง และตรงคำถาม`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userText }] }],
      }),
    });

    const data = await res.json();

    if (!res.ok || data.error) {
      const errMsg = data?.error?.message || `HTTP ${res.status}`;
      return `ระบบ AI แจ้งเตือน: ${errMsg.slice(0, 200)}`;
    }

    return (
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      "ขออภัยครับ ขณะนี้ระบบขัดข้องชั่วคราว ติดต่อทีมงานได้ที่โทร 095-4869796 หรือดูรายละเอียดที่ fare-drive.com ได้เลยครับ"
    );
  } catch (err) {
    return `ระบบ AI แจ้งเตือน: ${err.message}`;
  }
}

async function replyToLine(replyToken, text, accessToken) {
  if (!accessToken) return;
  await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      replyToken,
      messages: [{ type: "text", text: text.slice(0, 4900) }],
    }),
  });
}
