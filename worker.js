const FIREBASE_DB_URL = "https://faredrive-5af1c-default-rtdb.asia-southeast1.firebasedatabase.app";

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

          const aiReply = await handleMessageWithGemini(userText, env.GEMINI_API_KEY);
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

async function handleMessageWithGemini(userText, apiKey) {
  if (!apiKey) {
    return "ระบบ AI แจ้งเตือน: ไม่พบ GEMINI_API_KEY ใน Cloudflare Settings";
  }

  const systemPrompt = `คุณคือแอดมินผู้ช่วยของ faredrive (fare-drive.com) บริการเช่ารถพร้อมคนขับทั่วไทยในงบที่คุณตั้งเองได้ และระบบหลังบ้านสำหรับแอดมิน/ทีมงานส่งงานโต๊ะ

[กฎการตอบกลับสำคัญ]
1. ตอบเป็นภาษาเดียวกับที่ลูกค้าถาม (รองรับ 4 ภาษา: ไทย, อังกฤษ, จีน, รัสเซีย)
2. ห้ามใช้เครื่องหมาย Markdown เช่น ** หรือ ## ให้ใช้ข้อความธรรมดาที่อ่านง่ายและเว้นบรรทัดให้ชัดเจน
3. เบอร์โทรติดต่อด่วน: 095-4869796 | เว็บไซต์: fare-drive.com
4. ข้อมูลรถ: Sedan, SUV 5-7 ที่นั่ง (Fortuner/Pajero/MU-X), MPV (Innova Crysta/H-1 ฯลฯ)
5. การตั้งราคา: ลูกค้าปรับเพิ่ม-ลดทีละ 100 บาท หรือพิมพ์งบเองได้ มีตารางราคามาตรฐานในหัวข้อ 1 บน fare-drive.com
6. สำหรับคนขับ/ทีมงานส่งงานโต๊ะ (fare-drive.com?ref=FD101): งานไม่ปนกัน คอมมิชชันอัตโนมัติ ค่าบริการ 199 บาท หรือตลอดชีพ 499 บาท ทดลองใช้ฟรี 3 วันเต็ม

[การรับจองและส่งแบบฟอร์ม 4 ภาษา]
- หากลูกค้าบอกว่า "สนใจจองรถ" / "ต้องการจอง" / "book a car" / "预订" / "забронировать" แต่ยังให้ข้อมูลไม่ครบ (ขาดจุดรับ จุดส่ง วันเวลา ชื่อ หรือเบอร์โทร):
  ให้ส่งแบบฟอร์มเปล่า "เป็นภาษาเดียวกับที่ลูกค้าถาม" เพื่อให้ลูกค้าก๊อปไปกรอกส่งกลับมา:

  (ภาษาไทย):
  รบกวนกรอกรายละเอียดการจองส่งกลับมาได้เลยครับ:
  ชื่อ-เบอร์โทร:
  จุดรับ (หรือปักหมุด):
  จุดส่ง:
  วันที่-เวลา (ไฟล์ทบินถ้ามี):
  ประเภทรถ (Sedan/SUV/MPV):
  จำนวนคน / กระเป๋า:
  งบที่ต้องการ (บาท):

  (ภาษาอังกฤษ):
  Please fill in your booking details and reply:
  Name & Phone/WhatsApp/LINE:
  Pick-up location:
  Drop-off location:
  Date & Time (Flight no. if any):
  Car type (Sedan/SUV/MPV):
  Passengers / Luggage:
  Your budget (THB):

  (ภาษาจีน):
  请填写以下预订信息并回复我们：
  姓名与联系方式（电话/微信/LINE）：
  上车地点：
  目的地：
  日期与时间（如有航班号请填写）：
  车型（轿车 Sedan / 越野 SUV / 商务 MPV）：
  人数 / 行李数量：
  您的预算（泰铢 THB）：

  (ภาษารัสเซีย):
  Пожалуйста, заполните данные для бронирования:
  Имя и телефон/WhatsApp/LINE:
  Место подачи:
  Пункт назначения:
  Дата и время (номер рейса, если есть):
  Тип авто (Sedan/SUV/MPV):
  Кол-во пассажиров / багажа:
  Ваш бюджет (THB):

[การตรวจจับการจองเพื่อบันทึกลงระบบ]
- หากลูกค้าส่งข้อมูลการจองมาครบพอสมควร (อย่างน้อยมี: จุดรับ, จุดส่ง, และงบราคาหรือชื่อ/เบอร์โทร):
  ให้ตอบกลับมาเป็น JSON เท่านั้น (ห้ามมีข้อความอื่นปน) ในรูปแบบนี้:
  {
    "action": "create_booking",
    "lang": "th|en|zh|ru",
    "name": "ชื่อลูกค้า",
    "phone": "เบอร์โทรหรือช่องทางติดต่อ",
    "pickup": "จุดรับ",
    "dropoff": "จุดส่ง",
    "datetime": "วันที่และเวลา (รวมไฟล์ทบินถ้ามี)",
    "carType": "ประเภทรถ เช่น SUV 5-7 ที่นั่ง",
    "passengers": "จำนวนคน",
    "luggage": "จำนวนกระเป๋า",
    "budget": ตัวเลขงบลูกค้าเป็นจำนวนเต็ม เช่น 1500,
    "note": "หมายเหตุเพิ่มเติมถ้ามี"
  }`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userText }] }],
        generationConfig: {
          maxOutputTokens: 1000,
          temperature: 0.3,
        },
      }),
    });

    const data = await res.json();
    if (!res.ok || data.error) {
      const errMsg = data?.error?.message || `HTTP ${res.status}`;
      return `ระบบ AI แจ้งเตือน: ${errMsg.slice(0, 200)}`;
    }

    const rawText = (data?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
    if (!rawText) {
      return "ขออภัยครับ ขณะนี้ระบบขัดข้องชั่วคราว ติดต่อทีมงานได้ที่โทร 095-4869796 หรือดูรายละเอียดที่ fare-drive.com ได้เลยครับ";
    }

    // ตรวจสอบว่า AI ส่ง JSON สำหรับสร้าง Booking กลับมาหรือไม่
    const jsonMatch = rawText.match(/\{[\s\S]*"action"\s*:\s*"create_booking"[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const booking = JSON.parse(jsonMatch[0]);
        return await saveBookingToFirebase(booking);
      } catch (e) {
        console.error("JSON_PARSE_ERR:", e.message);
      }
    }

    // ลบเครื่องหมาย ** เผื่อหลุดมา
    return rawText.replace(/\*\*/g, "");
  } catch (err) {
    return `ระบบ AI แจ้งเตือน: ${err.message}`;
  }
}

async function saveBookingToFirebase(b) {
  const randomNum = Math.floor(100 + Math.random() * 900);
  const code = `LN${randomNum}`;
  const budget = Number(b.budget) || 0;
  const commission = Math.round(budget * 0.1);
  const driverNet = budget - commission;

  const payload = {
    code: code,
    source: "LINE_OA",
    status: "new",
    name: b.name || "-",
    phone: b.phone || "-",
    pickup: b.pickup || "-",
    dropoff: b.dropoff || "-",
    datetime: b.datetime || "-",
    carType: b.carType || "-",
    passengers: b.passengers || "-",
    luggage: b.luggage || "-",
    budget: budget,
    commission: commission,
    driverNet: driverNet,
    note: b.note || "",
    createdAt: Date.now(),
  };

  try {
    const fbRes = await fetch(`${FIREBASE_DB_URL}/bookings/${code}.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!fbRes.ok) {
      const fbErr = await fbRes.text();
      return `บันทึกเข้าระบบไม่สำเร็จ (${fbRes.status}): ${fbErr.slice(0, 100)}\nกรุณาติดต่อทีมงานที่โทร 095-4869796`;
    }
  } catch (err) {
    return `ไม่สามารถเชื่อมต่อฐานข้อมูลได้: ${err.message}\nกรุณาติดต่อทีมงานที่โทร 095-4869796`;
  }

  // ตอบกลับลูกค้าตามภาษาที่จองเข้ามา
  if (b.lang === "en") {
    return `Booking Confirmed! Code: #${code}\nRoute: ${payload.pickup} -> ${payload.dropoff}\nDate/Time: ${payload.datetime}\nCar: ${payload.carType} (${payload.passengers} pax / ${payload.luggage} bags)\nBudget: ${budget} THB\nName/Tel: ${payload.name} / ${payload.phone}\nOur team will contact you shortly. Urgent: 095-4869796`;
  }
  if (b.lang === "zh") {
    return `预订已收到！订单号：#${code}\n路线：${payload.pickup} -> ${payload.dropoff}\n时间：${payload.datetime}\n车型：${payload.carType}（${payload.passengers}人 / ${payload.luggage}件行李）\n预算：${budget} 泰铢\n联系：${payload.name} / ${payload.phone}\n团队将尽快与您确认。紧急电话：095-4869796`;
  }
  if (b.lang === "ru") {
    return `Бронирование принято! Код: #${code}\nМаршрут: ${payload.pickup} -> ${payload.dropoff}\nДата/время: ${payload.datetime}\nАвто: ${payload.carType} (${payload.passengers} пасс. / ${payload.luggage} баг.)\nБюджет: ${budget} THB\nКонтакт: ${payload.name} / ${payload.phone}\nМы скоро свяжемся с вами. Тел.: 095-4869796`;
  }

  return `รับจองเรียบร้อยครับ!\nรหัสการจอง: #${code}\n\nเส้นทาง: ${payload.pickup} → ${payload.dropoff}\nวัน-เวลา: ${payload.datetime}\nประเภทรถ: ${payload.carType} (${payload.passengers} คน / กระเป๋า ${payload.luggage} ใบ)\nงบลูกค้า: ${budget} บาท\nชื่อ-เบอร์โทร: ${payload.name} (${payload.phone})\n\nทีมงานได้รับข้อมูลเข้าระบบแล้วครับ จะรีบจัดรถและติดต่อยืนยันอีกครั้ง หากด่วนโทร 095-4869796`;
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
